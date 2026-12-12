/**
 * mollweide-projection.test.ts – Independent bisection oracle, equal-area
 * check, inverse round-trip, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mollweide-projection";

type Pt = [number, number];

const POINTS: Pt[] = [
    [-120, -45],
    [-60, 0],
    [0, 30],
    [45, 60],
    [150, -20],
];

function collect(points: Pt[]) {
    return [...mod.run({ points })];
}

/** Independent oracle: bisection on the monotone parametric equation. */
function projectByBisection(lon: number, lat: number) {
    const target = Math.PI * Math.sin(lat);
    let lo = -Math.PI / 2;
    let hi = Math.PI / 2;
    for (let i = 0; i < 120; i += 1) {
        const mid = (lo + hi) / 2;
        if (2 * mid + Math.sin(2 * mid) < target) lo = mid;
        else hi = mid;
    }
    const theta = (lo + hi) / 2;
    return {
        x: ((2 * Math.SQRT2) / Math.PI) * lon * Math.cos(theta),
        y: Math.SQRT2 * Math.sin(theta),
    };
}

describe("MollweideProjection", () => {
    it("matches an independent bisection solve of the parametric latitude", () => {
        const frames = collect(POINTS);
        const placed = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(placed.length).toBe(POINTS.length);
        POINTS.forEach(([lonDeg, latDeg], index) => {
            const expected = projectByBisection((lonDeg * Math.PI) / 180, (latDeg * Math.PI) / 180);
            expect(Number(placed[index]!.meta["x"])).toBeCloseTo(expected.x, 9);
            expect(Number(placed[index]!.meta["y"])).toBeCloseTo(expected.y, 9);
        });
    });

    it("is equal-area: det(J) / cos φ is constant", () => {
        const h = 1e-5;
        const ratios: number[] = [];
        for (const [lonDeg, latDeg] of POINTS) {
            const lon = (lonDeg * Math.PI) / 180;
            const lat = (latDeg * Math.PI) / 180;
            const p = projectByBisection(lon, lat);
            const px = projectByBisection(lon + h, lat);
            const py = projectByBisection(lon, lat + h);
            const det =
                ((px.x - p.x) / h) * ((py.y - p.y) / h) -
                ((py.x - p.x) / h) * ((px.y - p.y) / h);
            ratios.push(det / Math.cos(lat));
        }
        const first = ratios[0]!;
        for (const ratio of ratios) {
            expect(ratio).toBeCloseTo(first, 4);
        }
    });

    it("inverts the last point back to its longitude and latitude", () => {
        const frames = collect(POINTS);
        const inverse = frames.find((frame) => frame.codeLineNumber === 6)!;
        const [lonDeg, latDeg] = POINTS[POINTS.length - 1]!;
        expect(Number(inverse.meta["lon"])).toBeCloseTo((lonDeg * Math.PI) / 180, 9);
        expect(Number(inverse.meta["lat"])).toBeCloseTo((latDeg * Math.PI) / 180, 9);
    });

    it("emits well-formed frames that cover every pseudocode line", () => {
        const frames = collect(POINTS);
        expect(frames.length).toBeGreaterThan(POINTS.length);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBe(POINTS.length);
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
        const once = collect(POINTS);
        const twice = collect(POINTS);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
