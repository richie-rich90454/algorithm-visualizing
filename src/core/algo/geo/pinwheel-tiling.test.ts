/**
 * pinwheel-tiling.test.ts - Area conservation and similarity as the oracle,
 * plus frame shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pinwheel-tiling";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Pinwheel Tiling", () => {
    it("conserves area and keeps every child similar to the 1:2:sqrt(5) triangle", () => {
        for (const depth of [0, 1, 2]) {
            const last = frames({ depth }).at(-1);
            expect(Number(last?.meta.triangles)).toBe(5 ** depth);
            expect(Number(last?.meta.area)).toBeCloseTo(1, 9);
            if (depth > 0) {
                expect(Number(last?.meta.ratioMin)).toBeCloseTo(2, 9);
                expect(Number(last?.meta.ratioMax)).toBeCloseTo(2, 9);
            }
        }
    });

    it("emits well-formed frames whose edges reference present nodes", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
