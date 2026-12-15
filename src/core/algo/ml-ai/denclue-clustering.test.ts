/** denclue-clustering.test.ts - Independent density-attractor oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./denclue-clustering";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    points: Point[];
    bandwidth: number;
    maxIterations: number;
    tolerance: number;
    threshold: number;
    mergeRadius: number;
}

function sq(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** Independent DENCLUE: Gaussian mean shift, greedy merge, threshold. */
function oracle(input: Input): { positions: Point[]; clusters: number[] } {
    const n = input.points.length;
    const h2 = input.bandwidth ** 2;
    const normalizer = 1 / (n * 2 * Math.PI * h2);
    const density = (point: Point) =>
        input.points.reduce((sum, other) => sum + Math.exp(-sq(point, other) / (2 * h2)), 0) * normalizer;
    const shift = (point: Point): Point => {
        let weight = 0;
        let sx = 0;
        let sy = 0;
        for (const other of input.points) {
            const w = Math.exp(-sq(point, other) / (2 * h2));
            weight += w;
            sx += w * other[0];
            sy += w * other[1];
        }
        return [sx / weight, sy / weight];
    };

    let positions: Point[] = input.points.map((point) => [...point]);
    for (let iteration = 0; iteration < input.maxIterations; iteration += 1) {
        const targets = positions.map(shift);
        const movement = Math.max(...targets.map((target, index) => Math.hypot(target[0] - positions[index]![0], target[1] - positions[index]![1])), 0);
        positions = targets;
        if (movement < input.tolerance) {
            break;
        }
    }

    const groups: Array<{ representative: Point; members: number[] }> = [];
    positions.forEach((attractor, index) => {
        let group = groups.find((entry) => Math.hypot(entry.representative[0] - attractor[0], entry.representative[1] - attractor[1]) <= input.mergeRadius);
        if (!group) {
            group = { representative: [...attractor], members: [] };
            groups.push(group);
        }
        group.members.push(index);
    });
    const kept = groups.filter((group) => density(group.representative) >= input.threshold);
    const clusters = positions.map((_attractor, index) => {
        const group = groups.find((entry) => entry.members.includes(index))!;
        return kept.indexOf(group);
    });
    return { positions, clusters };
}

function checkFrames(frames: VisualFrame[], pointCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(pointCount);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber!);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("DenclueClustering", () => {
    it("matches an independent density-attractor oracle", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { points: [[0, 0], [0.2, 0.1], [5, 5], [5.2, 5.1], [10, 0]], bandwidth: 0.8, maxIterations: 20, tolerance: 1e-4, threshold: 0.04, mergeRadius: 0.05 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.points.length);
            const expected = oracle(input);
            const final = frames[frames.length - 1]!;
            expect(final.meta["clusters"]).toEqual(expected.clusters);
            const positions = final.meta["positions"] as number[];
            expected.positions.forEach((point, index) => {
                expect(positions[index * 2]!).toBeCloseTo(point[0], 6);
                expect(positions[index * 2 + 1]!).toBeCloseTo(point[1], 6);
            });
        }
    });

    it("performs the Gaussian mean-shift step exactly", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const start = frames[0]!.meta["positions"] as number[];
        const firstMove = frames.find((frame) => frame.codeLineNumber === 4)!.meta["positions"] as number[];
        const points = input.points;
        points.forEach((_point, index) => {
            const current: Point = [start[index * 2]!, start[index * 2 + 1]!];
            let weight = 0;
            let sx = 0;
            let sy = 0;
            for (const other of points) {
                const w = Math.exp(-sq(current, other) / (2 * input.bandwidth ** 2));
                weight += w;
                sx += w * other[0];
                sy += w * other[1];
            }
            expect(firstMove[index * 2]!).toBeCloseTo(sx / weight, 9);
            expect(firstMove[index * 2 + 1]!).toBeCloseTo(sy / weight, 9);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["positions"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["positions"]);
        expect(first).toEqual(second);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
