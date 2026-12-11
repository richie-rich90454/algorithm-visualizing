/** neural-gas.test.ts - Independent replay, quantization-error property, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./neural-gas";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function replay(points: Point[], m: number, iterations: number, seed: number): Point[] {
    const state = { s: seed >>> 0 };
    const random = (): number => {
        state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
        return (state.s + 0.5) / 4294967296;
    };
    const prototypes: Point[] = points.slice(0, m).map(([x, y]) => [x, y]);
    let epsilon = 0.5;
    let lambda = 2;
    for (let t = 0; t < iterations; t += 1) {
        const input = Math.min(points.length - 1, Math.floor(random() * points.length));
        const x = points[input]!;
        const distances = prototypes.map((prototype) => Math.hypot(prototype[0] - x[0], prototype[1] - x[1]));
        const ranks = distances
            .map((distance, index) => ({ index, distance }))
            .sort((a, b) => (a.distance !== b.distance ? a.distance - b.distance : a.index - b.index))
            .map((entry) => entry.index);
        const rankOf = new Array<number>(m).fill(0);
        ranks.forEach((prototype, rank) => {
            rankOf[prototype] = rank;
        });
        const factors = rankOf.map((rank) => Math.exp(-rank / lambda));
        for (let p = 0; p < m; p += 1) {
            const prototype = prototypes[p]!;
            const rate = epsilon * (factors[p] ?? 0);
            prototypes[p] = [prototype[0] + rate * (x[0] - prototype[0]), prototype[1] + rate * (x[1] - prototype[1])];
        }
        epsilon *= 0.95;
        lambda *= 0.9;
    }
    return prototypes;
}

function quantizationError(points: Point[], prototypes: Point[]): number {
    return points.reduce(
        (total, point) =>
            total + Math.min(...prototypes.map((prototype) => Math.hypot(point[0] - prototype[0], point[1] - prototype[1]))),
        0,
    );
}

function checkFrames(frames: VisualFrame[], points: number, prototypes: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(points + prototypes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["prototypesFlat"])).toBe(true);
    });
}

describe("Neural Gas", () => {
    const points: Point[] = [
        [-2, -1.4],
        [-1.6, -0.8],
        [-1.1, -1.9],
        [-0.7, -0.6],
        [0.4, 0.9],
        [0.9, 1.5],
        [1.4, 0.8],
        [1.8, 1.7],
    ];

    it("matches an independent replay of the rank-based updates", () => {
        const input = { points, prototypes: 3, iterations: 18, seed: 31 };
        const frames = [...mod.run(input)];
        checkFrames(frames, points.length, 3);
        const expected = replay(points, 3, 18, 31);
        const flat = frames[frames.length - 1]!.meta["prototypesFlat"] as number[];
        expected.forEach(([x, y], index) => {
            expect(flat[index * 2]).toBeCloseTo(x, 10);
            expect(flat[index * 2 + 1]).toBeCloseTo(y, 10);
        });
    });

    it("does not increase the quantization error", () => {
        const frames = [...mod.run({ points, prototypes: 3, iterations: 18, seed: 31 })];
        const initialError = quantizationError(points, points.slice(0, 3));
        const finalError = Number(frames[frames.length - 1]!.meta["quantizationError"]);
        expect(finalError).toBeLessThanOrEqual(initialError + 1e-9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(18 * 6 + 2);
        expect(generator.next().done).toBe(true);
    });
});
