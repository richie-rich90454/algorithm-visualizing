/**
 * rhumb-line-navigation.test.ts – Numerical arc-length oracle, constant
 * bearing property, due-east and due-north closed forms, frame shape,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./rhumb-line-navigation";

type LatLon = [number, number];

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;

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

function mercator(lat: number) {
    return Math.log(Math.tan(Math.PI / 4 + lat / 2));
}

function inverseMercator(y: number) {
    return 2 * Math.atan(Math.exp(y)) - Math.PI / 2;
}

function wrap(angle: number) {
    let value = angle;
    while (value > Math.PI) value -= 2 * Math.PI;
    while (value < -Math.PI) value += 2 * Math.PI;
    return value;
}

/** Independently integrate the metric ds² = dφ² + cos²φ dλ² along the path. */
function integrateDistance(start: LatLon, end: LatLon): number {
    const phi1 = rad(start[0]);
    const phi2 = rad(end[0]);
    const lambda1 = rad(start[1]);
    const lambda2 = rad(end[1]);
    const dLambda = wrap(lambda2 - lambda1);
    const psi1 = mercator(phi1);
    const dPsi = mercator(phi2) - psi1;
    const steps = 20000;
    let total = 0;
    let prevPhi = inverseMercator(psi1);
    for (let i = 1; i <= steps; i += 1) {
        const phi = inverseMercator(psi1 + (i / steps) * dPsi);
        const dPhi = phi - prevPhi;
        const dLam = dLambda / steps;
        total += Math.sqrt(dPhi * dPhi + Math.cos((phi + prevPhi) / 2) ** 2 * dLam * dLam);
        prevPhi = phi;
    }
    return total * R;
}

function lastMeta(input: unknown) {
    const frames = framesFor(input);
    return frames[frames.length - 1]!.meta;
}

describe("Rhumb Line Navigation", () => {
    it("matches the numerically integrated arc length", () => {
        for (const [start, end] of [
            [[40.71, -74.0], [51.51, -0.13]],
            [[10, 20], [-30, 140]],
            [[60, -10], [60, 50]],
        ] as Array<[LatLon, LatLon]>) {
            const distance = lastMeta({ start, end }).distance as number;
            expect(distance).toBeCloseTo(integrateDistance(start, end), -1);
        }
    });

    it("keeps the bearing constant along every segment", () => {
        const start: LatLon = [40.71, -74.0];
        const end: LatLon = [51.51, -0.13];
        const frames = framesFor({ start, end });
        const bearing = lastMeta({ start, end }).bearing as number;
        const last = frames[frames.length - 1]!;
        const points = last.entities
            .filter((entity) => entity.type === "node")
            .map((entity) => entity.value as LatLon)
            .sort((a, b) => a[1] - b[1]);
        for (let i = 1; i < points.length; i += 1) {
            const [lat1, lon1] = points[i - 1]!;
            const [lat2, lon2] = points[i]!;
            const dPhi = rad(lat2) - rad(lat1);
            const dLambda = wrap(rad(lon2) - rad(lon1));
            const local = ((Math.atan2(Math.cos(rad((lat1 + lat2) / 2)) * dLambda, dPhi) * 180) / Math.PI + 360) % 360;
            expect(local).toBeCloseTo(bearing, 3);
        }
    });

    it("matches the closed forms for due east and due north", () => {
        const east = lastMeta({ start: [30, 10], end: [30, 50] });
        expect(east.distance as number).toBeCloseTo(R * Math.cos(rad(30)) * rad(40), 3);
        expect(east.bearing as number).toBeCloseTo(90, 6);

        const north = lastMeta({ start: [10, 20], end: [40, 20] });
        expect(north.distance as number).toBeCloseTo(R * rad(30), 3);
        expect(north.bearing as number).toBeCloseTo(0, 6);
    });

    it("ends exactly at the destination", () => {
        const end: LatLon = [51.51, -0.13];
        const frames = framesFor({ start: [40.71, -74.0], end });
        const last = frames[frames.length - 1]!;
        const destination = last.entities.find((entity) => entity.id === `w-16`)!;
        const [lat, lon] = destination.value as LatLon;
        expect(lat).toBeCloseTo(end[0], 6);
        expect(lon).toBeCloseTo(end[1], 6);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(10);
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
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(100);
    });
});
