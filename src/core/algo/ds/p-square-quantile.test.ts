/**
 * p-square-quantile.test.ts – Property checks for the P² estimator.
 *
 * The oracle is the exact quantile of the stored stream, computed
 * independently with linear interpolation. The test also checks the two
 * marker invariants on every frame.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./p-square-quantile";

const input = mod.defaultInput as { stream: number[]; p: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function exactQuantile(values: number[], p: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    if (sorted.length === 0) {
        return 0;
    }
    const position = p * (sorted.length - 1);
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    const weight = position - lower;
    return (sorted[lower] as number) * (1 - weight) + (sorted[upper] as number) * weight;
}

describe("P2Quantile", () => {
    it("lands near the exact quantile", () => {
        const last = drain().at(-1) as VisualFrame;
        const estimate = last.meta.estimate as number;
        const exact = exactQuantile(input.stream, input.p);
        const range = Math.max(...input.stream) - Math.min(...input.stream);
        expect(Math.abs(estimate - exact)).toBeLessThanOrEqual(0.2 * range);
    });

    it("keeps heights and positions ordered on every frame", () => {
        for (const frame of drain()) {
            const heights = frame.meta.heights as number[];
            const positions = frame.meta.positions as number[];
            for (let i = 1; i < heights.length; i += 1) {
                expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1] as number);
                expect(positions[i]).toBeGreaterThanOrEqual(positions[i - 1] as number);
            }
            expect(frame.meta.estimate).toBe(heights[2]);
        }
    });

    it("tracks the running minimum and maximum at the outer markers", () => {
        const frames = drain();
        const last = frames.at(-1) as VisualFrame;
        const heights = last.meta.heights as number[];
        expect(heights[0]).toBe(Math.min(...input.stream));
        expect(heights[4]).toBe(Math.max(...input.stream));
    });

    it("emits well-formed grid frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
