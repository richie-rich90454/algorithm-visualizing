/** eight-point-fundamental-matrix.test.ts - Synthetic two-view oracle against the ground-truth F. */

import { describe, expect, it } from "vitest";
import mod from "./eight-point-fundamental-matrix";

type Pt = [number, number];
type Pt3 = [number, number, number];
type Corr = [Pt, Pt];

const FOCAL = 800;
const CX = 320;
const CY = 240;

function mul(A: number[][], B: number[][]): number[][] {
    return A.map((row) => B[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * B[k]![j]!, 0)));
}

function project(X: Pt3, R: number[][], t: number[]): Pt {
    const camera = R.map((row, i) => row[0]! * X[0] + row[1]! * X[1] + row[2]! * X[2] + t[i]!);
    const u = FOCAL * camera[0]! + CX * camera[2]!;
    const v = FOCAL * camera[1]! + CY * camera[2]!;
    return [u / camera[2]!, v / camera[2]!];
}

function skew(t: number[]): number[][] {
    return [
        [0, -t[2]!, t[1]!],
        [t[2]!, 0, -t[0]!],
        [-t[1]!, t[0]!, 0],
    ];
}

function groundTruth(R: number[][], t: number[]): number[][] {
    const Kinv = [
        [1 / FOCAL, 0, -CX / FOCAL],
        [0, 1 / FOCAL, -CY / FOCAL],
        [0, 0, 1],
    ];
    const KinvT = Kinv.map((_, j) => Kinv.map((row) => row[j]!));
    const E = mul(skew(t), R);
    return mul(mul(KinvT, E), Kinv);
}

function det3(F: number[][]): number {
    return (
        F[0]![0]! * (F[1]![1]! * F[2]![2]! - F[1]![2]! * F[2]![1]!) -
        F[0]![1]! * (F[1]![0]! * F[2]![2]! - F[1]![2]! * F[2]![0]!) +
        F[0]![2]! * (F[1]![0]! * F[2]![1]! - F[1]![1]! * F[2]![0]!)
    );
}

const POINTS: Pt3[] = [
    [-1, -0.5, 4],
    [1, -0.5, 5],
    [0.5, 0.5, 4.5],
    [-0.5, 0.8, 6],
    [0.2, -0.9, 7],
    [1.2, 0.6, 6.5],
    [-1.1, 0.3, 5.5],
    [0.8, -0.4, 5.2],
    [-0.3, -0.7, 6.8],
    [0.1, 0.9, 4.8],
];

function setup(): { corr: Corr[]; Fgt: number[][] } {
    const angle = 0.15;
    const R = [
        [Math.cos(angle), 0, Math.sin(angle)],
        [0, 1, 0],
        [-Math.sin(angle), 0, Math.cos(angle)],
    ];
    const t = [0.6, -0.2, 0.8];
    const corr = POINTS.map((X) => [project(X, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 0]), project(X, R, t)] as Corr);
    return { corr, Fgt: groundTruth(R, t) };
}

function finalFrame(corr: Corr[]) {
    let last;
    for (const frame of mod.run({ correspondences: corr })) last = frame;
    return last!;
}

describe("Eight-Point Fundamental Matrix", () => {
    it("recovers the ground-truth fundamental matrix up to scale", () => {
        const { corr, Fgt } = setup();
        const flat = finalFrame(corr).meta.F as number[];
        const F = [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
        const dot = F.flat().reduce((sum, value, i) => sum + value * Fgt.flat()[i]!, 0);
        const normF = Math.hypot(...F.flat());
        const normG = Math.hypot(...Fgt.flat());
        expect(Math.abs(dot) / (normF * normG)).toBeCloseTo(1, 6);
    });

    it("satisfies the epipolar constraint and is singular", () => {
        const { corr } = setup();
        const flat = finalFrame(corr).meta.F as number[];
        const F = [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
        expect(Math.abs(det3(F))).toBeLessThan(1e-9);
        for (const [p1, p2] of corr) {
            const line = F.map((row) => row[0]! * p1[0] + row[1]! * p1[1] + row[2]!);
            const residual = Math.abs(p2[0] * line[0]! + p2[1] * line[1]! + line[2]!);
            expect(residual).toBeLessThan(1e-6);
        }
    });

    it("is deterministic for the same input", () => {
        const { corr } = setup();
        expect(finalFrame(corr).meta.F).toEqual(finalFrame(corr).meta.F);
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const { corr } = setup();
        const frames = [...mod.run({ correspondences: corr })];
        expect(frames.length).toBeGreaterThan(10);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});
