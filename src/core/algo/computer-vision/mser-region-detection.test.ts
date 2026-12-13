/**
 * mser-region-detection.test.ts - Independent BFS component oracle per level,
 * stability recomputation, monotone area histories, frame shape, line
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mser-region-detection";
import type { VisualFrame } from "@/types";

interface Input {
    image: number[][];
}

interface History {
    birth: number;
    death: number;
    areas: number[];
}

interface Region {
    level: number;
    threshold: number;
    area: number;
    stability: number;
}

const DELTA = 1;
const STABILITY_THRESHOLD = 0.3;
const MIN_AREA = 2;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Connected components of {pixels <= threshold} under 4-connectivity. */
function bfsAreas(image: number[][], threshold: number): number[] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const seen = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
    const areas: number[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (seen[r]?.[c] || (image[r]?.[c] ?? 0) > threshold) continue;
            let area = 0;
            const stack: Array<[number, number]> = [[r, c]];
            seen[r]![c] = true;
            while (stack.length > 0) {
                const [x, y] = stack.pop() as [number, number];
                area += 1;
                for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as Array<[number, number]>) {
                    if (nx < 0 || nx >= rows || ny < 0 || ny >= cols) continue;
                    if (seen[nx]?.[ny] || (image[nx]?.[ny] ?? 0) > threshold) continue;
                    seen[nx]![ny] = true;
                    stack.push([nx, ny]);
                }
            }
            areas.push(area);
        }
    }
    return areas.sort((a, b) => a - b);
}

/** Stability selection recomputed from the recorded histories. */
function expectedRegions(components: History[]): Region[] {
    const keys = new Set<string>();
    const regions: Region[] = [];
    for (const component of components) {
        let best = Infinity;
        let bestLevel = -1;
        for (let k = 0; k < component.areas.length; k += 1) {
            const before = component.areas[k - DELTA];
            const after = component.areas[k + DELTA];
            const current = component.areas[k] as number;
            if (before === undefined || after === undefined || current <= 0) continue;
            const q = (after - before) / current;
            if (q < best) {
                best = q;
                bestLevel = component.birth + k;
            }
        }
        const area = bestLevel >= 0 ? (component.areas[bestLevel - component.birth] as number) : 0;
        if (best <= STABILITY_THRESHOLD && area >= MIN_AREA) {
            const key = `${bestLevel}-${area}`;
            if (!keys.has(key)) {
                keys.add(key);
                regions.push({ level: bestLevel, threshold: 0, area, stability: best });
            }
        }
    }
    return regions;
}

describe("MSER region detection", () => {
    const input = mod.defaultInput as Input;

    it("matches the BFS component oracle at every threshold level", () => {
        const levels = [...new Set(input.image.flat())].sort((a, b) => a - b);
        const frames = collect(input).filter((frame) => frame.codeLineNumber === 5);
        expect(frames).toHaveLength(levels.length);
        frames.forEach((frame, level) => {
            expect(frame.meta["level"]).toBe(level);
            expect(frame.meta["liveAreas"]).toEqual(bfsAreas(input.image, levels[level] as number));
        });
    });

    it("reports exactly the regions implied by the component histories", () => {
        const last = collect(input).at(-1)!;
        const components = last.meta["components"] as unknown as History[];
        const regions = last.meta["regions"] as unknown as Region[];
        const expected = expectedRegions(components);
        expect(regions.map((region) => `${region.level}-${region.area}`)).toEqual(
            expected.map((region) => `${region.level}-${region.area}`),
        );
        regions.forEach((region, index) => {
            expect(region.stability).toBeCloseTo(expected[index]!.stability, 5);
        });
        expect(regions.length).toBeGreaterThan(0);
    });

    it("keeps every component area non-decreasing over its life", () => {
        const last = collect(input).at(-1)!;
        for (const component of last.meta["components"] as unknown as History[]) {
            for (let k = 1; k < component.areas.length; k += 1) {
                expect(component.areas[k] as number).toBeGreaterThanOrEqual(component.areas[k - 1] as number);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.edges).toEqual([]);
            expect(frame.entities).toHaveLength(input.image.length * (input.image[0]?.length ?? 0));
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
