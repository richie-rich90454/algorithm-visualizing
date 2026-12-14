/**
 * butterfly-theorem-circle.test.ts - Independent chord and intersection
 * computation, midpoint check, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./butterfly-theorem-circle";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function chordPoints(radius: number, m: number, slope: number): [Pt, Pt] {
    const length = Math.hypot(1, slope);
    const ux = 1 / length;
    const uy = slope / length;
    const distance = Math.abs(m * ux);
    const halfChord = Math.sqrt(Math.max(0, radius * radius - distance * distance));
    const mid: Pt = [-m * uy * ux, m * ux * ux];
    return [
        [mid[0] + halfChord * ux, mid[1] + halfChord * uy],
        [mid[0] - halfChord * ux, mid[1] - halfChord * uy],
    ];
}

function meetAtY(u: Pt, v: Pt, y: number): Pt {
    const t = (y - u[1]) / (v[1] - u[1]);
    return [u[0] + t * (v[0] - u[0]), y];
}

function point(value: unknown): Pt {
    const pair = value as number[];
    return [Number(pair[0]), Number(pair[1])];
}

describe("ButterflyTheorem", () => {
    it("places P and Q symmetrically about M", () => {
        const input = mod.defaultInput as { radius: number; offset: number; slope1: number; slope2: number };
        const frames = collect(input);
        const frame = frames.find((f) => f.codeLineNumber === 5)!;
        const P = point(frame.meta["P"]);
        const Q = point(frame.meta["Q"]);
        const M: Pt = [0, input.offset];
        expect(P[1]).toBeCloseTo(M[1], 9);
        expect(Q[1]).toBeCloseTo(M[1], 9);
        expect((P[0] + Q[0]) / 2).toBeCloseTo(M[0], 9);
        expect((P[1] + Q[1]) / 2).toBeCloseTo(M[1], 9);
        expect(Math.abs(P[0] - Q[0])).toBeGreaterThan(1e-6);

        const [C, D] = chordPoints(input.radius, input.offset, input.slope1);
        const [E, F] = chordPoints(input.radius, input.offset, input.slope2);
        const p2 = meetAtY(D, E, input.offset);
        const q2 = meetAtY(C, F, input.offset);
        expect(p2[0]).toBeCloseTo(P[0], 6);
        expect(q2[0]).toBeCloseTo(Q[0], 6);
        expect(Math.abs(cross(sub(P, D), sub(E, D)))).toBeLessThan(1e-6);
        expect(Math.abs(cross(sub(Q, C), sub(F, C)))).toBeLessThan(1e-6);
    });

    it("emits well-formed point frames with unique ids and every code line used", () => {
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
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
