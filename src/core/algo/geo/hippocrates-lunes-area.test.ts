/**
 * hippocrates-lunes-area.test.ts - Independent semicircle-area check, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hippocrates-lunes-area";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: area of two lunes built from three semicircles. */
function oracle(a: number, b: number): { triangle: number; lunes: number } {
    const c = Math.sqrt(a * a + b * b);
    const semi = (s: number) => 0.5 * Math.PI * (s / 2) * (s / 2);
    const triangle = (a * b) / 2;
    const lunes = semi(a) + semi(b) - (semi(c) - triangle);
    return { triangle, lunes };
}

describe("HippocratesLunesArea", () => {
    it("matches the semicircle oracle for several right triangles", () => {
        const cases: Array<[number, number]> = [
            [3, 4],
            [5, 12],
            [8, 15],
        ];
        for (const [a, b] of cases) {
            const frames = collect({ a, b });
            const last = frames[frames.length - 1]!;
            const expected = oracle(a, b);
            expect(Number(last.meta["answer"])).toBeCloseTo(expected.lunes, 9);
            expect(Number(last.meta["triangleArea"])).toBeCloseTo(expected.triangle, 9);
            expect(Number(last.meta["answer"])).toBeCloseTo(expected.triangle, 9);
        }
    });

    it("emits well-formed point frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates with a numeric answer", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
