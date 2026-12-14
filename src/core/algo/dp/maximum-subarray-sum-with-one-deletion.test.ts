import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-subarray-sum-with-one-deletion";

const nums = [1, -2, 0, 3];

function collect(): VisualFrame[] {
    return Array.from(mod.run({ nums }));
}

/** Independent oracle: try every subarray and every optional single deletion. */
function oracle(values: number[]): number {
    let best = -Infinity;
    for (let start = 0; start < values.length; start += 1) {
        for (let end = start; end < values.length; end += 1) {
            const slice = values.slice(start, end + 1);
            const total = slice.reduce((sum, x) => sum + x, 0);
            best = Math.max(best, total);
            if (slice.length > 1) {
                for (let drop = 0; drop < slice.length; drop += 1) {
                    const without = slice.filter((_, index) => index !== drop);
                    best = Math.max(best, without.reduce((sum, x) => sum + x, 0));
                }
            }
        }
    }
    return best;
}

describe("MaximumSubarraySumWithOneDeletion", () => {
    it("matches exhaustive subarray deletion search", () => {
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
