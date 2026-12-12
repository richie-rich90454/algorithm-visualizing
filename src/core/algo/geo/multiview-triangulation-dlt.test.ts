/**
 * multiview-triangulation-dlt.test.ts – Round-trip projection oracle, frame
 * shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./multiview-triangulation-dlt";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function project(P: number[][], X: [number, number, number]): [number, number] {
    const h = [
        (P[0]?.[0] ?? 0) * X[0] + (P[0]?.[1] ?? 0) * X[1] + (P[0]?.[2] ?? 0) * X[2] + (P[0]?.[3] ?? 0),
        (P[1]?.[0] ?? 0) * X[0] + (P[1]?.[1] ?? 0) * X[1] + (P[1]?.[2] ?? 0) * X[2] + (P[1]?.[3] ?? 0),
        (P[2]?.[0] ?? 0) * X[0] + (P[2]?.[1] ?? 0) * X[1] + (P[2]?.[2] ?? 0) * X[2] + (P[2]?.[3] ?? 0),
    ];
    return [(h[0] ?? 0) / (h[2] ?? 1), (h[1] ?? 0) / (h[2] ?? 1)];
}

function recoveredPoint(input: unknown): number[] {
    const frames = collect(input);
    const last = frames[frames.length - 1]!;
    return last.meta["point"] as number[];
}

const P1 = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
];
const P2 = [
    [0.9, 0, 0.435, 1.2],
    [0, 1, 0, 0.3],
    [-0.435, 0, 0.9, 0.5],
];

describe("MultiviewTriangulation", () => {
    it("recovers the 3D point from exact projections", () => {
        const points: Array<[number, number, number]> = [
            [0.3, -0.2, 2],
            [-1, 0.5, 3],
            [1.5, 1, 1.2],
        ];
        for (const X of points) {
            const point1 = project(P1, X);
            const point2 = project(P2, X);
            const result = recoveredPoint({ P1, P2, point1, point2 });
            expect(result[0]).toBeCloseTo(X[0], 6);
            expect(result[1]).toBeCloseTo(X[1], 6);
            expect(result[2]).toBeCloseTo(X[2], 6);
        }
    });

    it("reports tiny reprojection errors for exact data", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["error1"])).toBeLessThan(1e-3);
        expect(Number(last.meta["error2"])).toBeLessThan(1e-3);
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with a 3D point", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["point"]).toBeDefined();
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
