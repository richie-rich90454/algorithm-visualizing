/** bisecting-k-means.test.ts - Independent divisive oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./bisecting-k-means";
import type { VisualFrame } from "@/types";

type Point = [number, number];
interface Input {
    points: Point[];
    k: number;
    maxIterations: number;
}

function sq(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

function centroid(points: Point[], members: number[]): Point {
    const sx = members.reduce((sum, m) => sum + points[m]![0], 0);
    const sy = members.reduce((sum, m) => sum + points[m]![1], 0);
    return [sx / members.length, sy / members.length];
}

/** Independent two-means: seeds are the first point and its farthest point. */
function split(members: number[], points: Point[], maxIterations: number): [number[], number[]] {
    const sorted = [...members].sort((a, b) => a - b);
    let a = sorted[0]!;
    let b = a;
    let far = -1;
    for (const m of sorted) {
        const d = sq(points[m]!, points[a]!);
        if (d > far) {
            far = d;
            b = m;
        }
    }
    if (b === a && sorted.length > 1) {
        b = sorted[1]!;
    }
    let ca: Point = [...points[a]!];
    let cb: Point = [...points[b]!];
    let previous = "";
    let last: [number[], number[]] = [[], []];
    for (let iter = 0; iter < maxIterations; iter += 1) {
        const groups: [number[], number[]] = [[], []];
        for (const m of sorted) {
            groups[sq(points[m]!, ca) <= sq(points[m]!, cb) ? 0 : 1].push(m);
        }
        if (groups[0].length === 0 || groups[1].length === 0) {
            const full = groups[0].length === 0 ? 1 : 0;
            const empty = 1 - full;
            let farMember = -1;
            let best = -1;
            for (const m of groups[full]) {
                const d = sq(points[m]!, full === 0 ? ca : cb);
                if (d > best) {
                    best = d;
                    farMember = m;
                }
            }
            if (farMember >= 0) {
                groups[full] = groups[full].filter((m) => m !== farMember);
                groups[empty].push(farMember);
            }
        }
        ca = centroid(points, groups[0]);
        cb = centroid(points, groups[1]);
        last = [[...groups[0]], [...groups[1]]];
        const signature = `${groups[0].join(",")}|${groups[1].join(",")}`;
        if (signature === previous) {
            break;
        }
        previous = signature;
    }
    return last;
}

/** Independent bisecting k-means returning final cluster memberships. */
function oracle(input: Input): number[][] {
    let clusters: number[][] = [input.points.map((_point, index) => index)];
    const k = Math.max(1, Math.min(input.k, Math.max(1, input.points.length)));
    while (clusters.length < k) {
        let chosen = 0;
        for (let i = 1; i < clusters.length; i += 1) {
            if (clusters[i]!.length > clusters[chosen]!.length) {
                chosen = i;
            }
        }
        if (clusters[chosen]!.length < 2) {
            break;
        }
        const [a, b] = split(clusters[chosen]!, input.points, input.maxIterations);
        clusters = clusters.flatMap((cluster, index) => (index === chosen ? [a, b] : [cluster]));
    }
    return clusters;
}

function checkFrames(frames: VisualFrame[], pointCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        const clusters = frame.meta["clusters"] as number[][];
        expect(Array.isArray(clusters)).toBe(true);
        expect(frame.entities.length).toBe(pointCount + clusters.length);
        expect(frame.entities.filter((e) => e.metadata["centroid"] === true).length).toBe(clusters.length);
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

describe("BisectingKMeans", () => {
    it("matches an independent divisive oracle", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            { points: [[0, 0], [0, 1], [10, 10], [10, 11], [5, 5]], k: 2, maxIterations: 10 },
            { points: [[0, 0], [1, 1], [2, 2], [3, 3]], k: 4, maxIterations: 5 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.points.length);
            const finalClusters = frames[frames.length - 1]?.meta["clusters"] as number[][];
            expect(finalClusters).toEqual(oracle(input));

            const flat = finalClusters.flat().sort((a, b) => a - b);
            expect(flat).toEqual(input.points.map((_point, index) => index).sort((a, b) => a - b));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => frame.meta["clusters"]);
        const second = [...mod.run(input)].map((frame) => frame.meta["clusters"]);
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
