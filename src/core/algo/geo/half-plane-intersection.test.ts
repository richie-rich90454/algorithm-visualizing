/**
 * half-plane-intersection.test.ts – Minimum viable test for Half-Plane Intersection.
 */

import { describe, expect, it } from "vitest";
import halfPlaneIntersection from "./half-plane-intersection";

describe("HalfPlaneIntersection", () => {
    it("yields at least one frame", () => {
        const generator = halfPlaneIntersection.run(halfPlaneIntersection.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = halfPlaneIntersection.run(halfPlaneIntersection.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("computes the convex intersection polygon of the half-planes", () => {
        const lines = (halfPlaneIntersection.defaultInput as { lines: number[][] }).lines as Array<
            [number, number, number, number]
        >;
        const frames = [...halfPlaneIntersection.run(halfPlaneIntersection.defaultInput)];
        const final = frames[frames.length - 1]!;
        const vertices = JSON.parse(final.meta["output"] as string) as Array<[number, number]>;
        expect(vertices.length).toBeGreaterThanOrEqual(3);
        for (const [x, y] of vertices) {
            for (const [x1, y1, x2, y2] of lines) {
                // Reported vertices are rounded to four decimals, so allow that slop.
                expect((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)).toBeGreaterThanOrEqual(-1e-3);
            }
        }
        // Independent oracle: clip a large box by every half-plane (Sutherland-Hodgman).
        let poly: Array<[number, number]> = [
            [-1e3, -1e3],
            [1e3, -1e3],
            [1e3, 1e3],
            [-1e3, 1e3],
        ];
        for (const [x1, y1, x2, y2] of lines) {
            const side = ([x, y]: [number, number]): number =>
                (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
            const out: Array<[number, number]> = [];
            for (let i = 0; i < poly.length; i += 1) {
                const cur = poly[i]!;
                const prev = poly[(i + poly.length - 1) % poly.length]!;
                const sc = side(cur);
                const sp = side(prev);
                if (sc >= 0 !== sp >= 0) {
                    const t = sp / (sp - sc);
                    out.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]);
                }
                if (sc >= 0) out.push(cur);
            }
            poly = out;
        }
        const area = (p: Array<[number, number]>): number =>
            Math.abs(
                p.reduce((sum, q, i) => {
                    const r = p[(i + 1) % p.length]!;
                    return sum + q[0] * r[1] - r[0] * q[1];
                }, 0),
            ) / 2;
        expect(area(vertices)).toBeCloseTo(area(poly), 3);
    });
});
