/**
 * ams-frequency-moment.test.ts – Tests for the AMS frequency-moment sketch.
 */

import { describe, expect, it } from "vitest";
import ams from "./ams-frequency-moment";
import type { VisualFrame } from "@/types";

function collect(input: unknown = ams.defaultInput): VisualFrame[] {
    return [...ams.run(input)];
}

function exactSecondMoment(stream: number[]): number {
    const counts = new Map<number, number>();
    for (const value of stream) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.values()].reduce((sum, f) => sum + f * f, 0);
}

describe("AMS frequency-moment sketch", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(ams.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("is exact when the stream contains a single repeated element", () => {
        const stream = [7, 7, 7, 7];
        const estimate = collect({ stream, copies: 5 }).at(-1)?.meta.estimate;
        expect(estimate).toBe(16);
    });

    it("stays close to the true second moment with many copies", () => {
        const stream = (ams.defaultInput as { stream: number[] }).stream;
        const estimate = collect({ stream, copies: 128 }).at(-1)?.meta.estimate as number;
        const exact = exactSecondMoment(stream);
        expect(estimate).toBeGreaterThan(0);
        expect(Math.abs(estimate - exact) / exact).toBeLessThan(0.5);
    });

    it("reports the exact moment alongside the estimate for reference", () => {
        const stream = (ams.defaultInput as { stream: number[] }).stream;
        const last = collect().at(-1);
        expect(last?.meta.exactMoment).toBe(exactSecondMoment(stream));
    });
});
