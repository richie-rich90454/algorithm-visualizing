/**
 * violation-heap.test.ts – Shape, termination, determinism and heap-order checks.
 */

import { describe, expect, it } from "vitest";
import violationHeap from "./violation-heap";

const collect = () => [...violationHeap.run(violationHeap.defaultInput)];

describe("ViolationHeap", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = violationHeap.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("graph");
        });
    });

    it("terminates and extracts minima in sorted order", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const extracted = last?.meta.extracted as number[];
        // Independent oracle: the two smallest keys ever present are 2 and 3.
        expect(extracted).toEqual([2, 3]);
        expect([...extracted].sort((a, b) => a - b)).toEqual(extracted);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((violationHeap.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.entities.map((e) => `${e.id}:${e.label}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
