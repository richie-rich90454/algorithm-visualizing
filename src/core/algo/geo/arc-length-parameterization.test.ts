/** arc-length-parameterization.test.ts - Linear ruler-walk oracle, spacing, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./arc-length-parameterization";

type Pt = [number, number];

const POLY: Pt[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [4, 1],
    [4, 4],
    [6, 4],
];
const SAMPLES = 9;

function framesFor(points: Pt[], samples: number) {
    const frames = [];
    for (const frame of mod.run({ points, samples })) frames.push(frame);
    return frames;
}

/** Independent oracle: walk the segments with a ruler instead of binary searching. */
function rulerWalk(points: Pt[], m: number): Pt[] {
    const lengths: number[] = [];
    let total = 0;
    for (let i = 0; i + 1 < points.length; i += 1) {
        const d = Math.hypot(points[i + 1]![0] - points[i]![0], points[i + 1]![1] - points[i]![1]);
        lengths.push(d);
        total += d;
    }
    const out: Pt[] = [];
    for (let k = 0; k < m; k += 1) {
        let remaining = (k * total) / (m - 1);
        let segment = 0;
        while (segment < lengths.length - 1 && remaining > lengths[segment]!) {
            remaining -= lengths[segment]!;
            segment += 1;
        }
        const frac = lengths[segment]! > 0 ? remaining / lengths[segment]! : 0;
        const a = points[segment]!;
        const b = points[segment + 1]!;
        out.push([a[0] + frac * (b[0] - a[0]), a[1] + frac * (b[1] - a[1])]);
    }
    return out;
}

describe("Arc-Length Parameterization", () => {
    it("matches an independent ruler walk", () => {
        const frames = framesFor(POLY, SAMPLES);
        const flat = frames[frames.length - 1]!.meta.samples as number[];
        const actual: Pt[] = [];
        for (let i = 0; i < flat.length; i += 2) actual.push([flat[i]!, flat[i + 1]!]);
        const expected = rulerWalk(POLY, SAMPLES);
        expect(actual.length).toBe(expected.length);
        expected.forEach((point, index) => {
            expect(actual[index]![0]).toBeCloseTo(point[0], 9);
            expect(actual[index]![1]).toBeCloseTo(point[1], 9);
        });
    });

    it("spaces consecutive samples evenly and keeps the endpoints", () => {
        const total = POLY.reduce(
            (sum, p, i) => (i === 0 ? sum : sum + Math.hypot(p[0] - POLY[i - 1]![0], p[1] - POLY[i - 1]![1])),
            0,
        );
        const frames = framesFor(POLY, SAMPLES);
        const flat = frames[frames.length - 1]!.meta.samples as number[];
        const pts: Pt[] = [];
        for (let i = 0; i < flat.length; i += 2) pts.push([flat[i]!, flat[i + 1]!]);
        expect(pts[0]).toEqual(POLY[0]);
        expect(pts[pts.length - 1]).toEqual(POLY[POLY.length - 1]);
        for (let i = 1; i < pts.length; i += 1) {
            const chord = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
            expect(chord).toBeGreaterThan(0);
            expect(chord).toBeLessThanOrEqual(total / (SAMPLES - 1) + 1e-9);
        }
    });

    it("is deterministic for the same input", () => {
        const descriptions = (): string[] => framesFor(POLY, SAMPLES).map((frame) => frame.description);
        expect(descriptions()).toEqual(descriptions());
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = framesFor(POLY, SAMPLES);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});
