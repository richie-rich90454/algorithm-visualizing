/**
 * diffracting-tree.test.ts – Operation-level tests for the diffracting tree.
 *
 * The oracle checks the counting-network step property after every frame:
 * leaf counts must be floor(t/w) or ceil(t/w) and must sum to the tokens seen.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./diffracting-tree";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function oracleCounts(width: number, tokens: number): number[] {
    const base = Math.floor(tokens / width);
    const extra = tokens % width;
    return [...Array.from({ length: width - extra }, () => base), ...Array.from({ length: extra }, () => base + 1)];
}

describe("Diffracting tree", () => {
    it("emits well-formed frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("keeps the step property after every frame", () => {
        const frames = collect(mod.defaultInput);
        for (const frame of frames) {
            const counts = frame.meta.leafCounts as number[];
            const width = Number(frame.meta.width);
            const done = Number(frame.meta.tokensDone);
            expect(counts).toHaveLength(width);
            expect(counts.reduce((sum, value) => sum + value, 0)).toBe(done);
            const sorted = [...counts].sort((a, b) => a - b);
            expect(sorted).toEqual(oracleCounts(width, done));
            expect(Number(frame.meta.max) - Number(frame.meta.min)).toBeLessThanOrEqual(1);
            expect(frame.meta.smooth).toBe(true);
        }
        const last = frames[frames.length - 1];
        expect(last?.meta.tokensDone).toBe(7);
    });

    it("works for another width and token count", () => {
        const frames = collect({ width: 8, tokens: 11 });
        const last = frames[frames.length - 1];
        const counts = [...(last?.meta.leafCounts as number[])].sort((a, b) => a - b);
        expect(counts).toEqual(oracleCounts(8, 11));
        expect(last?.meta.tokensDone).toBe(11);
    });

    it("references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = mod.pseudocode ?? [];
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(500);
    });
});
