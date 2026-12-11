/**
 * spherical-polygon-area.test.ts – Independent boundary-integral oracle,
 * known latitude-band area, orientation and start-vertex invariance, frame
 * shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./spherical-polygon-area";

type LatLon = [number, number];

const R = 6371.0088;

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

function finalMeta(input: unknown) {
    const frames = framesFor(input);
    return frames[frames.length - 1]!.meta;
}

const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Exact line integral of the vector potential −sin φ dλ around a polygon whose
 * edges are straight in longitude-latitude. Independent of the module's
 * Chamberlain-Duquette trapezoidal sum.
 */
function boundaryIntegralArea(polygon: LatLon[]): number {
    let total = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const [lat1, lon1] = polygon[i]!;
        const [lat2, lon2] = polygon[(i + 1) % polygon.length]!;
        const p1 = rad(lat1);
        const p2 = rad(lat2);
        const dLon = rad(lon2) - rad(lon1);
        const dLat = p2 - p1;
        const contribution =
            Math.abs(dLat) < 1e-12
                ? -dLon * Math.sin(p1)
                : (-dLon * (Math.cos(p1) - Math.cos(p2))) / dLat;
        total += contribution;
    }
    return Math.abs(total) * R * R;
}

const CASES: LatLon[][] = [
    [
        [0, 0],
        [0, 10],
        [10, 10],
        [10, 0],
    ],
    [
        [10, 10],
        [10, 50],
        [40, 50],
        [40, 10],
    ],
    [
        [-20, -20],
        [-20, 20],
        [20, 20],
        [20, -20],
    ],
];

describe("Spherical Polygon Area", () => {
    it("matches the independent boundary-integral oracle", () => {
        for (const polygon of CASES) {
            const enclosed = finalMeta({ polygon }).enclosed as number;
            expect(enclosed).toBeCloseTo(boundaryIntegralArea(polygon), 3);
        }
    });

    it("matches the exact area of a latitude band", () => {
        const polygon: LatLon[] = [
            [0, 0],
            [0, 30],
            [20, 30],
            [20, 0],
        ];
        const expected = R * R * rad(30) * (Math.sin(rad(20)) - Math.sin(0));
        expect(finalMeta({ polygon }).enclosed as number).toBeCloseTo(expected, 3);
    });

    it("is invariant under reversing the order and rotating the start", () => {
        const polygon = CASES[1]!;
        const base = finalMeta({ polygon });
        const reversed = finalMeta({ polygon: [...polygon].reverse() });
        const rotated = finalMeta({ polygon: [...polygon.slice(1), polygon[0]!] });
        expect(reversed.enclosed as number).toBeCloseTo(base.enclosed as number, 6);
        expect(reversed.signedArea as number).toBeCloseTo(-(base.signedArea as number), 6);
        expect(rotated.enclosed as number).toBeCloseTo(base.enclosed as number, 6);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(8);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(200);
    });
});
