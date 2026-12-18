/**
 * largest-inscribed-circle-convex-polygon.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./largest-inscribed-circle-convex-polygon";

type Pt = [number, number];

function cross(origin: Pt, a: Pt, b: Pt): number {
    return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

function inside(polygon: Pt[], point: Pt): boolean {
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];
        if (cross(a, b, point) < -1e-9) {
            return false;
        }
    }
    return true;
}

function clearance(polygon: Pt[], point: Pt): number {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 1e-12) {
            continue;
        }
        best = Math.min(best, cross(a, b, point) / length);
    }
    return best;
}

function collect(input: unknown = mod.defaultInput): Generator<VisualFrame, void, unknown> {
    return mod.run(input);
}

function lastFrame(input: unknown = mod.defaultInput): VisualFrame {
    let last: VisualFrame | undefined;
    for (const frame of collect(input)) {
        last = frame;
    }
    if (!last) {
        throw new Error("no frames");
    }
    return last;
}

describe("LargestInscribedCircleConvexPolygon", () => {
    it("returns a center inside the polygon with the claimed clearance", () => {
        const polygon = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const frame = lastFrame();
        const radius = frame.meta.radius as number;
        const center = frame.meta.center as number[];
        const point: Pt = [center[0] ?? 0, center[1] ?? 0];
        expect(inside(polygon, point)).toBe(true);
        expect(clearance(polygon, point)).toBeGreaterThanOrEqual(radius - 1e-6);
    });

    it("is within one grid cell of a brute-force sample", () => {
        const polygon = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const radius = lastFrame().meta.radius as number;
        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        for (const point of polygon) {
            minX = Math.min(minX, point[0]);
            minY = Math.min(minY, point[1]);
            maxX = Math.max(maxX, point[0]);
            maxY = Math.max(maxY, point[1]);
        }
        const samples = 60;
        const dx = (maxX - minX) / samples;
        const dy = (maxY - minY) / samples;
        let best = 0;
        for (let i = 0; i <= samples; i += 1) {
            for (let j = 0; j <= samples; j += 1) {
                const point: Pt = [minX + i * dx, minY + j * dy];
                if (inside(polygon, point)) {
                    best = Math.max(best, clearance(polygon, point));
                }
            }
        }
        const cell = Math.hypot(dx, dy);
        expect(radius).toBeGreaterThanOrEqual(best - 1e-9);
        expect(radius - best).toBeLessThan(2 * cell);
    });

    it("finds the exact inradius of a square", () => {
        const frame = lastFrame({
            polygon: [
                [0, 0],
                [4, 0],
                [4, 4],
                [0, 4],
            ],
        });
        expect(frame.meta.radius as number).toBeCloseTo(2, 3);
        const center = frame.meta.center as number[];
        expect(center[0]).toBeCloseTo(2, 3);
        expect(center[1]).toBeCloseTo(2, 3);

        const clockwise = lastFrame({
            polygon: [
                [0, 0],
                [0, 4],
                [4, 4],
                [4, 0],
            ],
        });
        expect(clockwise.meta.radius as number).toBeCloseTo(2, 3);
    });

    it("emits well-formed frames", () => {
        const frames = [...collect()];
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("terminates and is deterministic", () => {
        const first = [...collect()].map((f) => f.description);
        const second = [...collect()].map((f) => f.description);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(second);
    });
});
