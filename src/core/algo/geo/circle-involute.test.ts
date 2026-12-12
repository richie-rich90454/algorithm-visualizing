/**
 * circle-involute.test.ts – Independent formula oracle, tangency, string
 * length, arc length, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./circle-involute";

type Sample = { t: number; p: [number, number] };

function collect(input: unknown) {
    return [...mod.run(input)];
}

function samples(frames: ReturnType<typeof collect>): Sample[] {
    return frames
        .filter((frame) => frame.codeLineNumber === 2)
        .map((frame) => ({
            t: Number(frame.meta["t"]),
            p: [Number(frame.meta["px"]), Number(frame.meta["py"])],
        }));
}

describe("CircleInvolute", () => {
    it("matches the independent involute formula and stays tangent", () => {
        const radius = 1;
        const got = samples(collect({ radius, steps: 20 }));
        expect(got.length).toBe(21);
        for (const { t, p } of got) {
            const c: [number, number] = [radius * Math.cos(t), radius * Math.sin(t)];
            const expected: [number, number] = [
                c[0] + radius * t * Math.sin(t),
                c[1] - radius * t * Math.cos(t),
            ];
            expect(p[0]).toBeCloseTo(expected[0], 9);
            expect(p[1]).toBeCloseTo(expected[1], 9);

            const dx = p[0] - c[0];
            const dy = p[1] - c[1];
            // The released string is tangent: (p - c) · c = 0.
            expect(dx * c[0] + dy * c[1]).toBeCloseTo(0, 9);
            // Its length is the released arc r·t.
            expect(Math.hypot(dx, dy)).toBeCloseTo(radius * t, 9);
        }
    });

    it("has arc length ½ r t² up to the chord discretization", () => {
        const radius = 2;
        const got = samples(collect({ radius, steps: 60 }));
        let chordSum = 0;
        for (let i = 1; i < got.length; i += 1) {
            chordSum += Math.hypot(
                got[i]!.p[0] - got[i - 1]!.p[0],
                got[i]!.p[1] - got[i - 1]!.p[1],
            );
        }
        const tLast = got[got.length - 1]!.t;
        const exact = 0.5 * radius * tLast * tLast;
        // Chords underestimate the arc, but with 60 samples they are close.
        expect(chordSum).toBeLessThanOrEqual(exact + 1e-9);
        expect(chordSum / exact).toBeGreaterThan(0.995);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
