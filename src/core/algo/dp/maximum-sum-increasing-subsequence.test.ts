import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-sum-increasing-subsequence";

const nums = [1, 101, 2, 3, 100, 4, 5];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ nums }));
}

/** Independent oracle: try every subset and keep the best strictly increasing one. */
function oracle(values: number[]): number {
    const n = values.length;
    let best = 0;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        let previous = -Infinity;
        let sum = 0;
        let increasing = true;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) === 0) continue;
            const value = values[i] ?? 0;
            if (value <= previous) {
                increasing = false;
                break;
            }
            previous = value;
            sum += value;
        }
        if (increasing && sum > best) best = sum;
    }
    return best;
}

describe("MaximumSumIncreasingSubsequence", () => {
    it("matches an exhaustive subset search", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"]).toBe(oracle(nums));
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
