import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./binary-strings-no-consecutive-ones";

const n = 6;

function collect(): VisualFrame[] {
    return Array.from(mod.run({ n }));
}

/** Independent oracle: enumerate every binary string and reject runs of 11. */
function oracle(length: number): number {
    let count = 0;
    for (let value = 0; value < 1 << length; value += 1) {
        const bits = value.toString(2).padStart(length, "0");
        if (!bits.includes("11")) count += 1;
    }
    return count;
}

describe("BinaryStringsNoConsecutiveOnes", () => {
    it("matches brute-force enumeration", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta["answer"]).toBe(oracle(n));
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
