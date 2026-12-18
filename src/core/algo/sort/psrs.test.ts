/**
 * psrs.test.ts – Correctness, frame-shape, termination and determinism checks
 * for Parallel Sorting by Regular Sampling.
 */

import { describe, expect, it } from "vitest";
import psrs, { psrsPlan, psrsSortValues } from "./psrs";

function framesFor(input: unknown) {
    return [...psrs.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = psrs.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(psrs.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Parallel Sorting by Regular Sampling", () => {
    it("sorts random arrays exactly like the reference for several processor counts", () => {
        const rand = lcg(99173);
        for (let trial = 0; trial < 50; trial += 1) {
            const length = rand() % 24;
            const input = Array.from({ length }, () => (rand() % 50) - 25);
            const expected = [...input].sort((a, b) => a - b);
            for (const p of [1, 2, 3, 4, 5]) {
                expect(psrsSortValues(input, p)).toEqual(expected);
                const plan = psrsPlan(input, p);
                expect(plan.sorted).toEqual(expected);
                expect(plan.merged.flat()).toEqual(expected);
            }
            const frames = framesFor({ array: input, processors: 3 });
            expect(frames.at(-1)?.entities.map((e) => e.value)).toEqual(expected);
            for (const frame of frames) {
                expect(
                    frame.entities
                        .map((e) => e.value)
                        .sort((a, b) => (a as number) - (b as number)),
                ).toEqual([...input].sort((a, b) => a - b));
            }
        }
    });

    it("handles empty and singleton inputs", () => {
        expect(psrsSortValues([], 3)).toEqual([]);
        expect(psrsSortValues([7], 4)).toEqual([7]);
        const emptyFrames = framesFor({ array: [], processors: 3 });
        expect(emptyFrames[0]?.entities).toEqual([]);
        expect(
            framesFor({ array: [9], processors: 2 })
                .at(-1)
                ?.entities.map((e) => e.value),
        ).toEqual([9]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(psrs.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = psrs.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(psrs.defaultInput);
        const second = framesFor(psrs.defaultInput);
        expect(second).toEqual(first);
    });
});
