/**
 * vincenty-inverse-geodesic.test.ts – closed-form special cases, numerical
 * meridian arc, symmetry, triangle inequality, frame shape and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./vincenty-inverse-geodesic";
import type { VisualFrame } from "@/types";

const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function distanceOf(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const frames = collect({ lat1, lon1, lat2, lon2 });
    return Number(frames[frames.length - 1]?.meta["distance"]);
}

/** Meridian radius of curvature at latitude phi (radians). */
function meridianRadius(phi: number): number {
    const s = Math.sin(phi);
    return (A * (1 - E2)) / Math.pow(1 - E2 * s * s, 1.5);
}

/** Independent Simpson integration of the meridian arc. */
function meridianArc(phi0: number, phi1: number, intervals = 20000): number {
    const h = (phi1 - phi0) / intervals;
    let sum = meridianRadius(phi0) + meridianRadius(phi1);
    for (let i = 1; i < intervals; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * meridianRadius(phi0 + i * h);
    }
    return (h / 3) * sum;
}

describe("VincentyInverseGeodesic", () => {
    it("matches the exact equatorial arc", () => {
        const deltaLon = 10;
        const expected = A * (deltaLon * Math.PI) / 180;
        expect(distanceOf(0, 0, 0, deltaLon)).toBeCloseTo(expected, 1);
    });

    it("matches a numerical meridian arc", () => {
        const expected = meridianArc(0, (45 * Math.PI) / 180);
        expect(distanceOf(0, 0, 45, 0)).toBeCloseTo(expected, 1);
    });

    it("is symmetric, zero on identical points, and obeys the triangle inequality", () => {
        const p: [number, number] = [37.7749, -122.4194];
        const q: [number, number] = [34.0522, -118.2437];
        const r: [number, number] = [40.7128, -74.006];
        const pq = distanceOf(p[0], p[1], q[0], q[1]);
        const qp = distanceOf(q[0], q[1], p[0], p[1]);
        expect(pq).toBeCloseTo(qp, 6);
        expect(distanceOf(p[0], p[1], p[0], p[1])).toBeCloseTo(0, 6);
        const qr = distanceOf(q[0], q[1], r[0], r[1]);
        const pr = distanceOf(p[0], p[1], r[0], r[1]);
        expect(pr).toBeLessThanOrEqual(pq + qr + 1e-6);
    });

    it("emits well-formed point frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(2);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
        expect(frames[frames.length - 1]?.meta["converged"]).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
