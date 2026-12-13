/**
 * gergonne-point.test.ts - Independent incircle-foot oracle, Ceva check,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gergonne-point";

type Pt = [number, number];

function distance(p: Pt, q: Pt): number {
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

function foot(point: Pt, from: Pt, to: Pt): Pt {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const t = ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) / (dx * dx + dy * dy);
    return [from[0] + t * dx, from[1] + t * dy];
}

function lineIntersect(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt | null {
    const d1x = p2[0] - p1[0];
    const d1y = p2[1] - p1[1];
    const d2x = p4[0] - p3[0];
    const d2y = p4[1] - p3[1];
    const denominator = d1x * d2y - d1y * d2x;
    if (Math.abs(denominator) < 1e-12) {
        return null;
    }
    const t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / denominator;
    return [p1[0] + t * d1x, p1[1] + t * d1y];
}

function cross(o: Pt, p: Pt, q: Pt): number {
    return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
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

describe("GergonnePoint", () => {
    it("matches perpendicular feet, Ceva, and cevian intersection", () => {
        const input = mod.defaultInput as { triangle: number[][] };
        const A = input.triangle[0] as Pt;
        const B = input.triangle[1] as Pt;
        const C = input.triangle[2] as Pt;
        const a = distance(B, C);
        const b = distance(C, A);
        const c = distance(A, B);
        const s = (a + b + c) / 2;
        const area = Math.abs(cross(A, B, C)) / 2;
        const r = area / s;
        const I: Pt = [
            (a * A[0] + b * B[0] + c * C[0]) / (a + b + c),
            (a * A[1] + b * B[1] + c * C[1]) / (a + b + c),
        ];

        const D = foot(I, B, C);
        const E = foot(I, C, A);
        const F = foot(I, A, B);
        for (const point of [D, E, F]) {
            expect(distance(I, point)).toBeCloseTo(r, 9);
        }
        expect(distance(B, D)).toBeCloseTo(s - b, 9);
        expect(distance(C, D)).toBeCloseTo(s - c, 9);
        expect(distance(C, E)).toBeCloseTo(s - c, 9);
        expect(distance(A, E)).toBeCloseTo(s - a, 9);
        expect(distance(A, F)).toBeCloseTo(s - a, 9);
        expect(distance(B, F)).toBeCloseTo(s - b, 9);

        const ceva = ((s - b) / (s - c)) * ((s - c) / (s - a)) * ((s - a) / (s - b));
        expect(ceva).toBeCloseTo(1, 12);

        const G = lineIntersect(A, D, B, E);
        expect(G).not.toBeNull();
        if (G) {
            expect(cross(G, C, F)).toBeCloseTo(0, 9);
            const frames = [...mod.run(mod.defaultInput)];
            const concurrency = frames.find((frame) => frame.codeLineNumber === 6);
            expect(concurrency?.meta["gx"]).toBeCloseTo(G[0], 5);
            expect(concurrency?.meta["gy"]).toBeCloseTo(G[1], 5);
        }
    });

    it("emits well-formed deterministic frames and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        checkFrames(first);
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("survives malformed and degenerate input", () => {
        const collapsed = [...mod.run({ triangle: [[0, 0], [0, 0], [0, 0]] })];
        expect(collapsed.length).toBeGreaterThan(0);
        const bad = [...mod.run({ triangle: "nope" })];
        expect(bad.length).toBeGreaterThan(0);
    });
});
