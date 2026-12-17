/** nagle-algorithm.test.ts - Byte preservation, coalescing, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { simulateNagle, type NagleWrite } from "./nagle-algorithm";
import type { VisualFrame } from "@/types";

const workloads: NagleWrite[][] = [
    [
        { size: 100, time: 0 },
        { size: 50, time: 1 },
        { size: 50, time: 2 },
        { size: 60, time: 3 },
        { size: 400, time: 4 },
    ],
    [
        { size: 1, time: 0 },
        { size: 1, time: 0 },
        { size: 1, time: 0 },
        { size: 1, time: 1 },
        { size: 1, time: 1 },
    ],
    [{ size: 1000, time: 0 }],
    [{ size: 0, time: 0 }],
    [],
];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("nagle");
    });
}

describe("Nagle small-segment coalescing", () => {
    it("preserves every byte and never exceeds the MSS", () => {
        for (const writes of workloads) {
            const mss = 200;
            const result = simulateNagle(writes, mss, 5, true);
            const written = writes.reduce((sum, write) => sum + write.size, 0);
            const sent = result.segments.reduce((sum, segment) => sum + segment.size, 0);
            expect(sent).toBe(written);
            expect(
                result.segments.every((segment) => segment.size > 0 && segment.size <= mss),
            ).toBe(true);
            for (const segment of result.segments) {
                if (segment.size < mss) expect(segment.unackedBefore).toBe(0);
            }
        }
    });

    it("sends no more segments than the no-Nagle baseline", () => {
        for (const writes of workloads) {
            const nagle = simulateNagle(writes, 64, 3, true);
            const immediate = simulateNagle(writes, 64, 3, false);
            expect(nagle.segments.length).toBeLessThanOrEqual(immediate.segments.length);
            expect(
                immediate.segments.every((segment) => segment.size > 0 && segment.size <= 64),
            ).toBe(true);
        }
    });

    it("is deterministic", () => {
        const writes = workloads[0] ?? [];
        expect(simulateNagle(writes, 200, 5, true)).toEqual(simulateNagle(writes, 200, 5, true));
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["preserved"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
