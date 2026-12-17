/**
 * minimum-cost-to-hire-k-workers.test.ts – Companion test for the hiring problem.
 *
 * The oracle tries every k-worker subset, charges the subset's maximum ratio
 * times its quality sum, and keeps the minimum. The module's sweep must match.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-cost-to-hire-k-workers";

function bruteForce(quality: number[], wage: number[], k: number): number {
    const size = Math.min(quality.length, wage.length);
    const width = Math.max(1, Math.min(size, k));
    let best = Number.POSITIVE_INFINITY;
    const picked: number[] = [];

    const choose = (start: number): void => {
        if (picked.length === width) {
            const totalQuality = picked.reduce((sum, index) => sum + (quality[index] ?? 0), 0);
            const rate = Math.max(
                ...picked.map((index) => (wage[index] ?? 0) / (quality[index] ?? 1)),
            );
            best = Math.min(best, rate * totalQuality);
            return;
        }
        for (let index = start; index <= size - (width - picked.length); index += 1) {
            picked.push(index);
            choose(index + 1);
            picked.pop();
        }
    };

    choose(0);
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Minimum Cost to Hire K Workers", () => {
    const CASES: { quality: number[]; wage: number[]; k: number }[] = [
        { quality: [10, 20, 5], wage: [70, 50, 30], k: 2 },
        { quality: [3, 1, 10, 10, 1], wage: [4, 8, 2, 2, 7], k: 3 },
        { quality: [5], wage: [9], k: 1 },
        { quality: [4, 4, 4], wage: [8, 8, 8], k: 2 },
        { quality: [1, 1, 1], wage: [0, 0, 0], k: 2 },
        { quality: [2, 3], wage: [6, 6], k: 2 },
        { quality: [10, 20], wage: [100, 50], k: 1 },
    ];

    it("agrees with the exhaustive subset oracle", () => {
        for (const testCase of CASES) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            const expected = bruteForce(testCase.quality, testCase.wage, testCase.k);
            expect(Number(last?.meta.answer), JSON.stringify(testCase)).toBeCloseTo(expected, 6);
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
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.id).toMatch(/^worker-\d+$/);
                expect(entity.type).toBe("bar");
            }
        });

        expect([...used].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("terminates when k exceeds the pool or the pool is empty", () => {
        const inputs: unknown[] = [
            { quality: [1, 2], wage: [3, 4], k: 99 },
            { quality: [], wage: [], k: 3 },
            {},
        ];
        for (const input of inputs) {
            let frames = 0;
            for (const frame of mod.run(input)) {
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
