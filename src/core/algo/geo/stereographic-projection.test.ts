/** stereographic-projection.test.ts - Round-trip inverse, circle preservation, pole handling. */

import { describe, expect, it } from "vitest";
import mod from "./stereographic-projection";

type Pt3 = [number, number, number];

function framesFor(points: Pt3[]) {
    const frames = [];
    for (const frame of mod.run({ points })) frames.push(frame);
    return frames;
}

function inverse(X: number, Y: number): Pt3 {
    const r2 = X * X + Y * Y;
    return [(2 * X) / (1 + r2), (2 * Y) / (1 + r2), (r2 - 1) / (1 + r2)];
}

describe("Stereographic Projection", () => {
    it("round-trips through the inverse map for points off the pole", () => {
        const points: Pt3[] = [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, -1],
            [0.6, 0, 0.8],
            [-0.48, 0.64, 0.6],
            [0.36, -0.48, -0.8],
        ];
        const frames = framesFor(points);
        const projections = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(projections.length).toBe(points.length);
        projections.forEach((frame, index) => {
            const back = inverse(frame.meta.px as number, frame.meta.py as number);
            const original = points[index]!;
            for (let k = 0; k < 3; k += 1) expect(back[k]).toBeCloseTo(original[k]!, 9);
        });
    });

    it("maps a latitude circle to a circle centered at the origin", () => {
        const z = 0.5;
        const r = Math.sqrt(1 - z * z);
        const points: Pt3[] = [];
        for (let i = 0; i < 12; i += 1) {
            const angle = (2 * Math.PI * i) / 12;
            points.push([r * Math.cos(angle), r * Math.sin(angle), z]);
        }
        const expected = r / (1 - z);
        for (const frame of framesFor(points)) {
            if (frame.codeLineNumber !== 4) continue;
            expect(Math.hypot(frame.meta.px as number, frame.meta.py as number)).toBeCloseTo(expected, 9);
        }
    });

    it("skips the projection pole without producing infinities", () => {
        const frames = framesFor([
            [0, 0, 1],
            [1, 0, 0],
        ]);
        const final = frames[frames.length - 1]!;
        expect(final.meta.skipped).toBe(1);
        expect(final.meta.projectedCount).toBe(1);
        for (const frame of frames) {
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        }
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = framesFor((mod.defaultInput as { points: Pt3[] }).points);
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});
