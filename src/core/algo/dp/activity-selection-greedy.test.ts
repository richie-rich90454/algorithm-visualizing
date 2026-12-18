import { describe, expect, it } from "vitest";
import mod from "./activity-selection-greedy";

/** Maximum number of pairwise non-overlapping activities (touching allowed). */
function bruteForce(intervals: number[][]): number {
    const n = intervals.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const picked = intervals.filter((_, i) => (mask & (1 << i)) !== 0);
        picked.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
        let ok = true;
        for (let i = 1; i < picked.length; i += 1) {
            if ((picked[i]![0] ?? 0) < (picked[i - 1]![1] ?? 0)) ok = false;
        }
        if (ok) best = Math.max(best, picked.length);
    }
    return best;
}

function answer(intervals: number[][]): number {
    const frames = [...mod.run({ intervals })];
    return frames[frames.length - 1]!.meta.answer as number;
}

describe("ActivitySelectionGreedy", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("finds the optimal count over every subset", () => {
        const cases: number[][][] = [
            [
                [1, 3],
                [2, 4],
                [3, 5],
            ],
            [
                [1, 2],
                [2, 3],
                [3, 4],
                [1, 4],
            ],
            [
                [0, 6],
                [1, 4],
                [3, 5],
                [5, 7],
                [8, 9],
                [5, 9],
            ],
        ];
        for (const intervals of cases) {
            expect(answer(intervals)).toBe(bruteForce(intervals));
        }
    });
});
