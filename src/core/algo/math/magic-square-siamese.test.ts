/** Magic-sum verification, permutation check, frame shape, coverage, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./magic-square-siamese";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function lines(grid: number[][]): number[] {
    const n = grid.length;
    const sums: number[] = [];
    let diagonal = 0;
    let anti = 0;
    grid.forEach((row, r) => {
        sums.push(row.reduce((total, value) => total + value, 0));
        sums.push(row.reduce((total, value, c) => total + (grid[c]?.[r] ?? 0), 0));
        diagonal += row[r] ?? 0;
        anti += row[n - 1 - r] ?? 0;
    });
    sums.push(diagonal, anti);
    return sums;
}

describe("Magic Square (Siamese Method)", () => {
    for (const n of [3, 5, 7, 8]) {
        it(`builds a valid ${n % 2 === 0 ? n + 1 : n} by ${n % 2 === 0 ? n + 1 : n} square from n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const grid = final?.["grid"] as number[][];
            const size = grid.length;
            const values = grid.flat().sort((a, b) => a - b);
            expect(values).toEqual(Array.from({ length: size * size }, (_v, i) => i + 1));
            const magic = (size * (size * size + 1)) / 2;
            for (const sum of lines(grid)) expect(sum).toBe(magic);
            expect(final?.["magic"]).toBe(magic);
        });
    }

    it("reproduces the classic 3 by 3 square", () => {
        const frames = [...mod.run({ n: 3 })];
        expect(frames[frames.length - 1]?.meta["grid"]).toEqual([
            [8, 1, 6],
            [3, 5, 7],
            [4, 9, 2],
        ]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
