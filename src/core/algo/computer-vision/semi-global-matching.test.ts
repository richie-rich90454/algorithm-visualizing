/**
 * semi-global-matching.test.ts - Independent plain-loop SGM oracle, disparity
 * map comparison, shift recovery, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./semi-global-matching";
import type { VisualFrame } from "@/types";

interface Input {
    left: number[][];
    right: number[][];
    maxDisparity: number;
    p1: number;
    p2: number;
}

const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent implementation with full cost volumes and plain loops. */
function oracle({ left, right, maxDisparity, p1, p2 }: Input): number[][] {
    const rows = left.length;
    const cols = left[0]?.length ?? 0;
    const sum: number[][][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => new Array<number>(maxDisparity).fill(0)),
    );
    const cost = (x: number, y: number, d: number): number =>
        x - d < 0 ? 255 : Math.abs((left[y]?.[x] ?? 0) - (right[y]?.[x - d] ?? 0));

    for (const [dx, dy] of DIRECTIONS) {
        const path: number[][][] = Array.from({ length: rows }, () =>
            Array.from({ length: cols }, () => new Array<number>(maxDisparity).fill(0)),
        );
        const xs = Array.from({ length: cols }, (_, i) => (dx < 0 ? cols - 1 - i : i));
        const ys = Array.from({ length: rows }, (_, i) => (dy < 0 ? rows - 1 - i : i));
        for (const y of ys) {
            for (const x of xs) {
                const px = x - dx;
                const py = y - dy;
                const inside = px >= 0 && px < cols && py >= 0 && py < rows;
                const previous = inside ? (path[py]?.[px] as number[]) : [];
                const m = inside ? Math.min(...previous) : 0;
                for (let d = 0; d < maxDisparity; d += 1) {
                    const options: number[] = [inside ? (previous[d] as number) : 0];
                    if (d > 0) options.push((inside ? (previous[d - 1] as number) : 0) + p1);
                    if (d + 1 < maxDisparity) options.push((inside ? (previous[d + 1] as number) : 0) + p1);
                    options.push(m + p2);
                    const value = cost(x, y, d) + Math.min(...options) - m;
                    path[y]![x]![d] = value;
                    (sum[y]![x] as number[])[d] = ((sum[y]![x] as number[])[d] as number) + value;
                }
            }
        }
    }

    return sum.map((row) =>
        row.map((costs) => {
            let best = 0;
            for (let d = 1; d < costs.length; d += 1) if ((costs[d] as number) < (costs[best] as number)) best = d;
            return best;
        }),
    );
}

describe("Semi-Global Matching", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent SGM implementation", () => {
        const final = collect(input).at(-1)!;
        expect(final.meta["finalDisparity"]).toEqual(oracle(input));
    });

    it("recovers the one-pixel shift away from the border", () => {
        const final = collect(input).at(-1)!;
        const disparity = final.meta["finalDisparity"] as number[][];
        for (let y = 0; y < disparity.length; y += 1) {
            for (let x = 1; x < (disparity[y] as number[]).length; x += 1) {
                expect((disparity[y] as number[])[x]).toBe(1);
            }
        }
    });

    it("keeps every disparity inside the configured range", () => {
        for (const frame of collect(input)) {
            const map = frame.meta["disparityMap"] as number[][];
            for (const row of map) {
                for (const value of row) {
                    expect(value).toBeGreaterThanOrEqual(0);
                    expect(value).toBeLessThan(input.maxDisparity);
                }
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.left.length * (input.left[0]?.length ?? 0));
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
