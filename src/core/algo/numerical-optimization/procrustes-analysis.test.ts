/**
 * procrustes-analysis.test.ts - Known-rotation recovery, brute-force grid optimum.
 */

import { describe, expect, it } from "vitest";
import mod from "./procrustes-analysis";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

const normalize = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;

function center(pts: Pt[]): { c: Pt; centered: Pt[] } {
    const n = pts.length;
    const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
    return { c, centered: pts.map(([x, y]): Pt => [x - c[0], y - c[1]]) };
}

function residual(pts: Pt[], target: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < pts.length; i += 1) {
        const dx = pts[i]![0] - target[i]![0];
        const dy = pts[i]![1] - target[i]![1];
        sum += dx * dx + dy * dy;
    }
    return Math.sqrt(sum);
}

function bruteForceAngle(A: Pt[], B: Pt[]): number {
    const { c: ca, centered: Ac } = center(A);
    const { c: cb } = center(B);
    let best = 0;
    let bestRes = Infinity;
    for (let deg = -180; deg < 180; deg += 0.5) {
        const t = (deg * Math.PI) / 180;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const aligned = Ac.map(([x, y]): Pt => [c * x - s * y + cb[0], s * x + c * y + cb[1]]);
        const r = residual(aligned, B);
        if (r < bestRes) {
            bestRes = r;
            best = deg;
        }
    }
    return best;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThanOrEqual(2 * n);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const e of frame.entities)
            expect(Number.isFinite(e.x) && Number.isFinite(e.y)).toBe(true);
    });
}

const A: Pt[] = [
    [0, 0],
    [2, 0],
    [0, 1.5],
    [2, 1.5],
    [1, 0.7],
    [0.3, 1.1],
];

function rotated(phiDeg: number, tx: number, ty: number): Pt[] {
    const t = (phiDeg * Math.PI) / 180;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return A.map(([x, y]): Pt => [c * x - s * y + tx, s * x + c * y + ty]);
}

describe("ProcrustesAnalysis", () => {
    it("recovers a known rotation and translation", () => {
        for (const phi of [30, 90, -45, 170]) {
            const B = rotated(phi, 3, -2);
            const frames = [...mod.run({ a: A, b: B })];
            checkFrames(frames, A.length);
            const recovered = Number(frames.at(-1)!.meta["angleDeg"]);
            expect(normalize(recovered)).toBeCloseTo(normalize(phi), 6);
            expect(Number(frames.at(-1)!.meta["residualAfter"])).toBeLessThan(1e-9);
        }
    });

    it("matches an exhaustive grid search for the optimal angle", () => {
        const B: Pt[] = [
            [1, 1],
            [2.5, 0.5],
            [0.4, 2.2],
            [2.1, 2.4],
            [1.2, 1.6],
            [0.8, 0.9],
        ];
        const frames = [...mod.run({ a: A, b: B })];
        const recovered = Number(frames.at(-1)!.meta["angleDeg"]);
        const brute = bruteForceAngle(A, B);
        expect(Math.abs(normalize(recovered - brute))).toBeLessThan(1);
    });

    it("never worsens the residual", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const before = Number(frames[5]!.meta["residualBefore"]);
        const after = Number(frames[5]!.meta["residualAfter"]);
        expect(after).toBeLessThanOrEqual(before + 1e-12);
    });

    it("references every pseudocode line and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
