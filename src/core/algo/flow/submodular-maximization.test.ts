import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./submodular-maximization";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
        usedLines.add(frame.codeLineNumber!);
    });
    expect(usedLines.size).toBe(module.pseudocode!.length);
}

/** Independent greedy oracle written directly from the definition. */
function naiveGreedy(sets: number[][], k: number): { chosen: number[]; covered: number } {
    const covered = new Set<number>();
    const chosen: number[] = [];
    for (let round = 0; round < k; round += 1) {
        let best = -1;
        let bestGain = 0;
        sets.forEach((set, index) => {
            if (chosen.includes(index)) return;
            const gain = set.filter((element) => !covered.has(element)).length;
            if (gain > bestGain) {
                bestGain = gain;
                best = index;
            }
        });
        if (best < 0) break;
        chosen.push(best);
        for (const element of sets[best]!) covered.add(element);
    }
    return { chosen, covered: covered.size };
}

/** Exhaustive optimum over all subsets of size at most k. */
function bruteForce(sets: number[][], k: number): number {
    let best = 0;
    for (let mask = 0; mask < 1 << sets.length; mask += 1) {
        let bits = 0;
        for (let index = 0; index < sets.length; index += 1) {
            if (mask & (1 << index)) bits += 1;
        }
        if (bits > k) continue;
        const covered = new Set<number>();
        for (let index = 0; index < sets.length; index += 1) {
            if (mask & (1 << index)) {
                for (const element of sets[index]!) covered.add(element);
            }
        }
        best = Math.max(best, covered.size);
    }
    return best;
}

describe("Submodular Maximization", () => {
    it("terminates with well-formed frames", () => {
        checkFrames([...module.run(module.defaultInput)]);
    });

    it("matches greedy and respects the (1 - 1/e) guarantee", () => {
        const sets = [
            [0, 1, 2],
            [2, 3, 4],
            [1, 4, 5, 6],
            [0, 6, 7],
            [3, 5, 7],
        ];
        const k = 3;
        const frames = [...module.run({ elements: 8, sets, k })];
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        const expected = naiveGreedy(sets, k);
        expect(last.meta.chosen).toEqual(expected.chosen);
        expect(last.meta.totalCovered).toBe(expected.covered);
        const optimum = bruteForce(sets, k);
        expect(expected.covered).toBeGreaterThanOrEqual((1 - 1 / Math.E) * optimum - 1e-9);
    });

    it("stops early when no set adds anything", () => {
        const frames = [...module.run({ elements: 3, sets: [[0], [0], [0]], k: 3 })];
        checkFrames(frames);
        const last = frames[frames.length - 1]!;
        expect(last.meta.totalCovered).toBe(1);
        expect((last.meta.chosen as number[]).length).toBe(1);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...module.run(module.defaultInput)]);
        const second = JSON.stringify([...module.run(module.defaultInput)]);
        expect(first).toBe(second);
    });
});
