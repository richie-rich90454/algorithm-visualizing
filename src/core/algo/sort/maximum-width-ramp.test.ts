/**
 * maximum-width-ramp.test.ts - Companion test.
 *
 * The oracle checks every pair i < j directly, which is quadratic but shares
 * nothing with the module's monotonic-stack sweeps.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-width-ramp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function oracle(values: number[]): number {
    let best = 0;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            if ((values[i] as number) <= (values[j] as number)) best = Math.max(best, j - i);
        }
    }
    return best;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("Maximum Width Ramp", () => {
    it("matches the quadratic pair oracle", () => {
        const random = seeded(2718);
        for (let trial = 0; trial < 150; trial += 1) {
            const n = Math.floor(random() * 31);
            const values = Array.from({ length: n }, () => Math.floor(random() * 15) - 5);
            const frames = collect(values);
            const last = frames[frames.length - 1];
            expect(last?.meta.best, JSON.stringify(values)).toBe(oracle(values));
        }
    });

    it("handles empty, increasing, decreasing, and duplicate arrays", () => {
        const cases: Array<[number[], number]> = [
            [[], 0],
            [[7], 0],
            [[1, 2, 3, 4, 5], 4],
            [[5, 4, 3, 2, 1], 0],
            [[3, 3, 3], 2],
            [[6, 0, 8, 2, 1, 5], 4],
        ];
        for (const [values, expected] of cases) {
            const frames = collect(values);
            expect(frames[frames.length - 1]?.meta.best, JSON.stringify(values)).toBe(expected);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);

        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.id).toMatch(/^bar-\d+$/);
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates on degenerate inputs", () => {
        for (const input of [[], [1], [2, 2], [9, 8, 7, 6, 5, 4, 3, 2, 1]]) {
            const generator = mod.run(input);
            let frames = 0;
            for (const frame of generator) {
                expect(Array.isArray(frame.entities)).toBe(true);
                frames += 1;
                if (frames > 5000) throw new Error("generator did not terminate");
            }
            expect(frames).toBeGreaterThan(0);
        }
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
