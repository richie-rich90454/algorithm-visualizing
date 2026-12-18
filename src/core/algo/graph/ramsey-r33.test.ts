/**
 * ramsey-r33.test.ts - Independent exhaustive-coloring oracle, witness check,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ramsey-r33";
import type { VisualFrame } from "@/types";

/** First n >= 2 with no monochromatic-triangle 2-coloring of K_n, or 0. */
function oracleRamsey(maxN: number): number {
    for (let n = 2; n <= maxN; n += 1) {
        const pairs: Array<[number, number]> = [];
        for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) pairs.push([i, j]);
        let colorable = false;
        for (let mask = 0; mask < 1 << pairs.length && !colorable; mask += 1) {
            const color = new Array<number>(n).fill(0);
            pairs.forEach(([i, j], bit) => {
                const c = ((mask >> bit) & 1) + 1;
                color[i] = (color[i] as number) | (1 << (j * 2 + c));
                color[j] = (color[j] as number) | (1 << (i * 2 + c));
            });
            let hasTriangle = false;
            for (let a = 0; a < n && !hasTriangle; a += 1) {
                for (let b = a + 1; b < n && !hasTriangle; b += 1) {
                    for (let c = b + 1; c < n && !hasTriangle; c += 1) {
                        for (let k = 1; k <= 2; k += 1) {
                            const ab = ((color[a] as number) >> (b * 2 + k)) & 1;
                            const ac = ((color[a] as number) >> (c * 2 + k)) & 1;
                            const bc = ((color[b] as number) >> (c * 2 + k)) & 1;
                            if (ab && ac && bc) hasTriangle = true;
                        }
                    }
                }
            }
            if (!hasTriangle) colorable = true;
        }
        if (!colorable) return n;
    }
    return 0;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Ramsey Number R(3,3)", () => {
    it("matches an independent exhaustive-coloring oracle", () => {
        expect(oracleRamsey(6)).toBe(6);
        const frames = collect({ maxN: 6 });
        checkFrames(frames);
        expect(Number(frames.at(-1)?.meta["ramseyNumber"])).toBe(6);

        const limited = collect({ maxN: 5 });
        checkFrames(limited);
        expect(Number(limited.at(-1)?.meta["ramseyNumber"])).toBe(0);
    });

    it("exhibits a triangle-free coloring of K5", () => {
        const frames = collect({ maxN: 6 });
        const witness = frames.find((frame) => frame.meta["n"] === 5 && frame.codeLineNumber === 5);
        expect(witness).toBeDefined();
        const colored = witness?.edges.filter((edge) => edge.label !== "") ?? [];
        expect(colored.length).toBe(10);
        const labels = witness?.entities.map((entity) => entity.id) ?? [];
        const pairColor = new Map<string, string>();
        for (const edge of colored) pairColor.set(`${edge.sourceId}|${edge.targetId}`, edge.label);
        const colorOf = (a: string, b: string): string | undefined =>
            pairColor.get(`${a}|${b}`) ?? pairColor.get(`${b}|${a}`);
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                for (let k = j + 1; k < labels.length; k += 1) {
                    const colors = [
                        colorOf(labels[i]!, labels[j]!),
                        colorOf(labels[j]!, labels[k]!),
                        colorOf(labels[i]!, labels[k]!),
                    ];
                    expect(colors.some((c) => c === undefined)).toBe(false);
                    expect(new Set(colors).size).toBeGreaterThan(1);
                }
            }
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
