/** Tableau invariants, brute-force LIS/LDS oracle, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./robinson-schensted";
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
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function lisLength(values: number[]): number {
    const dp = values.map(() => 1);
    for (let i = 0; i < values.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
            if ((values[j] as number) < (values[i] as number)) dp[i] = Math.max(dp[i] as number, (dp[j] as number) + 1);
        }
    }
    return Math.max(0, ...dp);
}

function ldsLength(values: number[]): number {
    const dp = values.map(() => 1);
    for (let i = 0; i < values.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
            if ((values[j] as number) > (values[i] as number)) dp[i] = Math.max(dp[i] as number, (dp[j] as number) + 1);
        }
    }
    return Math.max(0, ...dp);
}

describe("Robinson-Schensted (RSK)", () => {
    for (const [permutation, coverage] of [
        [[3, 1, 4, 5, 2], true],
        [[5, 4, 3, 2, 1], true],
        [[1, 2, 3, 4, 5], false],
    ] as Array<[number[], boolean]>) {
        it(`builds valid tableaux for ${permutation.join(", ")}`, () => {
            const frames = [...mod.run({ permutation })];
            checkFrames(frames, coverage);
            const meta = frames[frames.length - 1]?.meta;
            const insertion = meta?.["insertion"] as number[][];
            const recording = meta?.["recording"] as number[][];
            const shape = meta?.["shape"] as number[];

            expect(shape[0]).toBe(lisLength(permutation));
            expect(shape.length).toBe(ldsLength(permutation));
            for (let i = 1; i < shape.length; i += 1) expect(shape[i] as number).toBeLessThanOrEqual(shape[i - 1] as number);

            expect(insertion.flat().sort((a, b) => a - b)).toEqual(permutation.slice().sort((a, b) => a - b));
            expect(recording.flat().sort((a, b) => a - b)).toEqual(permutation.map((_v, i) => i + 1));

            insertion.forEach((row, r) => {
                for (let c = 1; c < row.length; c += 1) expect(row[c] as number).toBeGreaterThan(row[c - 1] as number);
                for (let c = 0; c < row.length; c += 1) {
                    const below = insertion[r + 1]?.[c];
                    if (below !== undefined) expect(below).toBeGreaterThan(row[c] as number);
                }
            });
            recording.forEach((row, r) => {
                for (let c = 1; c < row.length; c += 1) expect(row[c] as number).toBeGreaterThan(row[c - 1] as number);
                for (let c = 0; c < row.length; c += 1) {
                    const below = recording[r + 1]?.[c];
                    if (below !== undefined) expect(below).toBeGreaterThan(row[c] as number);
                }
            });
            expect(recording.length).toBe(insertion.length);
            recording.forEach((row, r) => expect(row.length).toBe(insertion[r]?.length));
        });
    }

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
