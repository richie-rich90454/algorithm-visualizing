/** frenet-serret-frame.test.ts - Circumradius oracle on a circle and a line. */

import { describe, expect, it } from "vitest";
import mod from "./frenet-serret-frame";

type Pt = [number, number];

function framesFor(points: Pt[]) {
    const frames = [];
    for (const frame of mod.run({ points })) frames.push(frame);
    return frames;
}

function circle(radius: number, count: number): Pt[] {
    const pts: Pt[] = [];
    for (let i = 0; i < count; i += 1) {
        const angle = (2 * Math.PI * i) / count;
        pts.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
    }
    return pts;
}

describe("Frenet–Serret Frame", () => {
    it("recovers curvature 1/R on a circle of radius R", () => {
        const radius = 4;
        const frames = framesFor(circle(radius, 16));
        const curvatures = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => frame.meta.curvature as number);
        expect(curvatures.length).toBe(14);
        for (const kappa of curvatures) {
            expect(kappa).toBeCloseTo(1 / radius, 2);
        }
    });

    it("reports near-zero curvature on a straight line", () => {
        const line: Pt[] = [
            [0, 0],
            [1, 0],
            [2, 0],
            [3, 0],
            [4, 0],
        ];
        const curvatures = framesFor(line)
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => frame.meta.curvature as number);
        for (const kappa of curvatures) expect(kappa).toBeLessThan(1e-9);
    });

    it("produces unit, perpendicular tangent and normal pointing at the circle center", () => {
        const radius = 3;
        const frames = framesFor(circle(radius, 12));
        for (const frame of frames) {
            if (frame.codeLineNumber !== 5) continue;
            const vertex = frame.meta.vertex as number;
            const tx = frame.meta.tx as number;
            const ty = frame.meta.ty as number;
            const nx = frame.meta.nx as number;
            const ny = frame.meta.ny as number;
            expect(Math.hypot(tx, ty)).toBeCloseTo(1, 6);
            expect(Math.hypot(nx, ny)).toBeCloseTo(1, 6);
            expect(tx * nx + ty * ny).toBeCloseTo(0, 6);
            const angle = (2 * Math.PI * vertex) / 12;
            const px = radius * Math.cos(angle);
            const py = radius * Math.sin(angle);
            expect(nx * (-px) + ny * (-py)).toBeGreaterThan(0);
        }
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = framesFor((mod.defaultInput as { points: Pt[] }).points);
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
