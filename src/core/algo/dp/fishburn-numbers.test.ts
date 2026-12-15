import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./fishburn-numbers";

/** Independent oracle: enumerate every ascent sequence by definition. */
function oracle(n: number): number {
    let count = 0;
    const walk = (sequence: number[]): void => {
        if (sequence.length === n) {
            count += 1;
            return;
        }
        let ascents = 0;
        for (let i = 1; i < sequence.length; i += 1) {
            if ((sequence[i] ?? 0) > (sequence[i - 1] ?? 0)) ascents += 1;
        }
        for (let value = 0; value <= ascents + 1; value += 1) {
            walk([...sequence, value]);
        }
    };
    walk([0]);
    return count;
}

function collect(length = 6): VisualFrame[] {
    return Array.from(mod.run({ length }));
}

describe("FishburnNumbers", () => {
    it("matches brute-force ascent sequence enumeration", () => {
        const known = [1, 2, 5, 15, 53, 217];
        for (let n = 2; n <= 6; n += 1) {
            const frames = Array.from(mod.run({ length: n }));
            const last = frames[frames.length - 1];
            expect(last?.meta["answer"]).toBe(oracle(n));
            expect(last?.meta["answer"]).toBe(known[n - 1]);
        }
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
