/**
 * ivf-index.test.ts – Oracle check, frame shape, termination, determinism.
 *
 * The oracle reassigns points to centroids with plain loops, ranks the
 * centroids itself, and rescans the chosen lists, so the generator's
 * bookkeeping is never trusted. A full-probe run is also checked against
 * brute force.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ivf-index";

const points = [
    [0, 0],
    [0.6, 0.4],
    [2, 2],
    [5, 5],
    [5.4, 4.6],
    [8, 0],
    [9, 2],
];
const centroids = [
    [0.3, 0.2],
    [5, 5],
    [8.5, 1],
];
const queries = [
    [0.1, 0.3],
    [4.8, 5.2],
    [8.2, 0.6],
    [3, 3],
];

const d2 = (a: number[], b: number[]): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function assignAll(): number[][] {
    const lists: number[][] = centroids.map(() => []);
    points.forEach((point, index) => {
        let best = 0;
        for (let c = 1; c < centroids.length; c += 1) {
            if (d2(point, centroids[c]) < d2(point, centroids[best])) best = c;
        }
        lists[best].push(index);
    });
    return lists;
}

function oracle(probeCount: number): Array<{ best: number; probe: number[] }> {
    const lists = assignAll();
    return queries.map((query) => {
        const ranked = centroids
            .map((centroid, index) => ({ index, distance: d2(query, centroid) }))
            .sort((a, b) => a.distance - b.distance || a.index - b.index)
            .map((entry) => entry.index);
        const probe = ranked.slice(0, probeCount);
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const list of probe) {
            for (const pointIndex of lists[list]) {
                const distance = d2(query, points[pointIndex]);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = pointIndex;
                }
            }
        }
        return { best, probe };
    });
}

function bestOf(frames: VisualFrame[]): VisualFrame[] {
    return frames.filter((frame) => frame.meta.complete !== undefined);
}

describe("Inverted File Index", () => {
    it("probes the nearest centroids and returns the best scanned point", () => {
        const nprobe = 2;
        const frames = drain({ points, centroids, queries, nprobe });
        const reports = bestOf(frames);
        const expected = oracle(nprobe);
        expect(reports.length).toBe(queries.length);
        reports.forEach((frame, index) => {
            expect(frame.meta.best).toBe(expected[index].best);
            expect(String(frame.meta.probe).split(",").map(Number)).toEqual(expected[index].probe);
        });
    });

    it("matches brute force when every list is probed", () => {
        const frames = drain({ points, centroids, queries, nprobe: centroids.length });
        const reports = bestOf(frames);
        queries.forEach((query, index) => {
            let best = -1;
            let bestDistance = Number.POSITIVE_INFINITY;
            points.forEach((point, pointIndex) => {
                const distance = d2(query, point);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = pointIndex;
                }
            });
            expect(reports[index].meta.best).toBe(best);
            expect(reports[index].meta.complete).toBe(true);
        });
    });

    it("stores every point exactly once", () => {
        const frames = drain({ points, centroids, queries, nprobe: 2 });
        const lastBuild = frames.filter((frame) => frame.meta.point !== undefined).at(-1);
        expect(lastBuild).toBeDefined();
        const counts = String(lastBuild?.meta.counts).split(",").map(Number);
        expect(counts.reduce((sum, value) => sum + value, 0)).toBe(points.length);
        const assignment = String(lastBuild?.meta.assignment).split(",").map(Number);
        expect(assignment.length).toBe(points.length);
        expect(assignment.every((list) => list >= 0 && list < centroids.length)).toBe(true);
        expect(assignment).toEqual(assignAll().flatMap((list, index) => list.map(() => index)).sort((a, b) => a - b));
    });

    it("emits well-formed frames", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            for (const entity of frame.entities) {
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        });
    });

    it("references every pseudocode line", () => {
        const seen = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic", () => {
        expect(drain(mod.defaultInput)).toEqual(drain(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
