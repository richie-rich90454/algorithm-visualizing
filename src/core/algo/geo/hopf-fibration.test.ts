/**
 * hopf-fibration.test.ts - Independent quaternion and Hopf-map oracle, circle
 * fit, Gauss linking integral, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hopf-fibration";

interface V3 {
    x: number;
    y: number;
    z: number;
}

function gaussLinking(a: V3[], b: V3[]): number {
    let total = 0;
    for (let i = 0; i < a.length; i += 1) {
        const a0 = a[i] as V3;
        const a1 = a[(i + 1) % a.length] as V3;
        const dax = a1.x - a0.x;
        const day = a1.y - a0.y;
        const daz = a1.z - a0.z;
        for (let j = 0; j < b.length; j += 1) {
            const b0 = b[j] as V3;
            const b1 = b[(j + 1) % b.length] as V3;
            const dbx = b1.x - b0.x;
            const dby = b1.y - b0.y;
            const dbz = b1.z - b0.z;
            const rx = a0.x - b0.x;
            const ry = a0.y - b0.y;
            const rz = a0.z - b0.z;
            const cx = day * dbz - daz * dby;
            const cy = daz * dbx - dax * dbz;
            const cz = dax * dby - day * dbx;
            const norm = (rx * rx + ry * ry + rz * rz) ** 1.5;
            if (norm > 1e-12) {
                total += (rx * cx + ry * cy + rz * cz) / norm;
            }
        }
    }
    return total / (4 * Math.PI);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeDefined();
        if (frame.codeLineNumber !== undefined) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber);
        }
    });
    expect(used.size).toBe(lines.length);
}

describe("HopfFibration", () => {
    it("lifts every fiber sample to a unit pair with the right Hopf image", () => {
        const input = mod.defaultInput as { basePoints: number[][] };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const samples = last?.entities.filter((entity) => entity.id.startsWith("f-")) ?? [];
        expect(samples.length).toBe(input.basePoints.length * 36);

        for (const entity of samples) {
            const base = Number(entity.metadata["base"]);
            const alpha = Number(entity.metadata["alpha"]);
            const pair = input.basePoints[base] as number[];
            const phi = pair[0] as number;
            const theta = pair[1] as number;
            const re1 = Math.cos(phi / 2) * Math.cos(theta + alpha);
            const im1 = Math.cos(phi / 2) * Math.sin(theta + alpha);
            const re2 = Math.sin(phi / 2) * Math.cos(alpha);
            const im2 = Math.sin(phi / 2) * Math.sin(alpha);

            expect(re1 * re1 + im1 * im1 + re2 * re2 + im2 * im2).toBeCloseTo(1, 12);
            expect(2 * (re1 * re2 + im1 * im2)).toBeCloseTo(Math.sin(phi) * Math.cos(theta), 12);
            expect(2 * (im1 * re2 - re1 * im2)).toBeCloseTo(Math.sin(phi) * Math.sin(theta), 12);
            expect(re1 * re1 + im1 * im1 - re2 * re2 - im2 * im2).toBeCloseTo(Math.cos(phi), 12);

            const denominator = 1 - im2;
            expect(Number(entity.metadata["X"])).toBeCloseTo(re1 / denominator, 6);
            expect(Number(entity.metadata["Y"])).toBeCloseTo(im1 / denominator, 6);
            expect(Number(entity.metadata["Z"])).toBeCloseTo(re2 / denominator, 6);
        }
    });

    it("projects each fiber to a circle and links the first two once", () => {
        const input = mod.defaultInput as { basePoints: number[][] };
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const samples = last?.entities.filter((entity) => entity.id.startsWith("f-")) ?? [];

        const byFiber: V3[][] = input.basePoints.map(() => []);
        for (const entity of samples) {
            const base = Number(entity.metadata["base"]);
            byFiber[base]?.push({
                x: Number(entity.metadata["X"]),
                y: Number(entity.metadata["Y"]),
                z: Number(entity.metadata["Z"]),
            });
        }

        for (const points of byFiber) {
            expect(points.length).toBe(36);

            const p0 = points[0] as V3;
            const p1 = points[1] as V3;
            const p2 = points[2] as V3;
            const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
            const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
            const norm = (a: V3): number => Math.sqrt(dot(a, a));
            const scale = (a: V3, k: number): V3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
            const u = scale(sub(p1, p0), 1 / norm(sub(p1, p0)));
            const w0 = sub(p2, p0);
            const w = scale(sub(w0, scale(u, dot(w0, u))), 1 / norm(sub(w0, scale(u, dot(w0, u)))));

            const coords = points.map((point) => {
                const offset = sub(point, p0);
                return [dot(offset, u), dot(offset, w)] as [number, number];
            });
            const x1 = (coords[1] as [number, number])[0];
            const [x2, y2] = coords[2] as [number, number];
            const cx = x1 / 2;
            const cy = (x2 * x2 + y2 * y2 - x1 * x2) / (2 * y2);
            const radius = Math.hypot(cx, cy);
            coords.forEach(([x, y]) => {
                expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(radius, 6);
            });

            const nx = (p1.y - p0.y) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.y - p0.y);
            const ny = (p1.z - p0.z) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.z - p0.z);
            const nz = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
            const planeNorm = Math.hypot(nx, ny, nz);
            points.forEach((point) => {
                const offset = (point.x - p0.x) * nx + (point.y - p0.y) * ny + (point.z - p0.z) * nz;
                expect(Math.abs(offset) / planeNorm).toBeLessThan(1e-6);
            });
        }

        const linking = gaussLinking(byFiber[0] as V3[], byFiber[1] as V3[]);
        expect(Math.abs(linking)).toBeGreaterThan(0.95);
        expect(Math.abs(linking)).toBeLessThan(1.05);
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("survives malformed input", () => {
        const frames = [...mod.run({ basePoints: [] })];
        expect(frames.length).toBeGreaterThan(0);
        const bad = [...mod.run({ basePoints: [[Number.NaN, 9]] })];
        expect(bad.length).toBeGreaterThan(0);
    });
});
