import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./curve-shortening-flow";

type Point = [number, number];

function polygonArea(points: Point[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (a && b) sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

function perimeter(points: Point[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (a && b) sum += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    return sum;
}

function isConvex(points: Point[]): boolean {
    let sign = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        const c = points[(i + 2) % points.length];
        if (!a || !b || !c) continue;
        const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(cross) < 1e-12) continue;
        const current = cross > 0 ? 1 : -1;
        if (sign === 0) sign = current;
        else if (sign !== current) return false;
    }
    return true;
}

function snapshots(frames: VisualFrame[]): Point[][] {
    return frames
        .filter((frame) => frame.codeLineNumber === 0 || frame.codeLineNumber === 4)
        .map((frame) => (frame.meta["points"] as Point[]) ?? [])
        .filter((points) => points.length > 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect(used.size).toBe(lines.length);
}

describe("CurveShorteningFlow", () => {
    it("shrinks area and perimeter while preserving convexity", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const points = snapshots(frames);
        expect(points.length).toBeGreaterThan(2);
        for (let i = 0; i < points.length; i += 1) {
            const current = points[i];
            if (!current) continue;
            expect(isConvex(current), `snapshot ${i}`).toBe(true);
            if (i > 0) {
                const previous = points[i - 1];
                if (!previous) continue;
                expect(polygonArea(current)).toBeLessThan(polygonArea(previous));
                expect(perimeter(current)).toBeLessThan(perimeter(previous));
            }
        }
    });

    it("keeps a regular hexagon regular with a geometric radius decay", () => {
        const radius = 3;
        const points: Point[] = Array.from({ length: 6 }, (_, i) => {
            const theta = (2 * Math.PI * i) / 6;
            return [radius * Math.cos(theta), radius * Math.sin(theta)];
        });
        const frames = [...mod.run({ points, steps: 6, rate: 0.2 })];
        const snapshotsHex = snapshots(frames);
        for (let i = 0; i < snapshotsHex.length; i += 1) {
            const current = snapshotsHex[i];
            if (!current) continue;
            const radii = current.map((p) => Math.hypot(p[0], p[1]));
            const expected = radius * Math.pow(0.8, i);
            for (const r of radii) expect(r).toBeCloseTo(expected, 9);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
