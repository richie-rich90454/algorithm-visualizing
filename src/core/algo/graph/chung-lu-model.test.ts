import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import chungLu from "./chung-lu-model";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...chungLu.run(input)];
}

const weights = [3, 3, 2, 2, 1, 1];

function expectedEdges(w: number[]): number {
    const total = w.reduce((a, b) => a + b, 0);
    let sum = 0;
    for (let i = 0; i < w.length; i += 1) {
        for (let j = i + 1; j < w.length; j += 1) {
            sum += total > 0 ? Math.min(1, ((w[i] ?? 0) * (w[j] ?? 0)) / total) : 0;
        }
    }
    return sum;
}

describe("Chung-Lu Random Graph", () => {
    it("produces simple graphs whose degrees match the edge list", () => {
        const frames = collect(chungLu.defaultInput);
        const last = frames[frames.length - 1];
        const edges = last?.edges ?? [];
        const ids = new Set(edges.map((e) => e.id));
        expect(ids.size).toBe(edges.length);
        const degree = new Map<string, number>();
        for (const edge of edges) {
            expect(edge.sourceId).not.toBe(edge.targetId);
            degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
            degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
        }
        const reported = last?.meta.degrees as number[];
        const labels = ["A", "B", "C", "D", "E", "F"];
        labels.forEach((label, i) => {
            expect(degree.get(`node-${label}`) ?? 0).toBe(reported[i]);
        });
        const sum = reported.reduce((a, b) => a + b, 0);
        expect(sum).toBe(2 * edges.length);
    });

    it("has the right average edge count across seeds", () => {
        let total = 0;
        const trials = 400;
        for (let seed = 1; seed <= trials; seed += 1) {
            const frames = collect({ weights, seed });
            total += (frames[frames.length - 1]?.meta.edgeCount as number) ?? 0;
        }
        expect(total / trials).toBeCloseTo(expectedEdges(weights), 0);
        expect(Math.abs(total / trials - expectedEdges(weights))).toBeLessThan(0.4);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(chungLu.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(chungLu.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const nodeIds = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(nodeIds.has(edge.sourceId)).toBe(true);
                expect(nodeIds.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(chungLu.pseudocode!.length);
    });

    it("saturates probability at 1 and never connects zero-weight vertices", () => {
        for (const seed of [1, 7, 2024]) {
            expect(collect({ weights: [10, 10], seed }).at(-1)?.meta.edgeCount).toBe(1);
            expect(collect({ weights: [0, 5, 0], seed }).at(-1)?.meta.edgeCount).toBe(0);
        }
    });

    it("terminates, is deterministic, and varies with the seed", () => {
        const count = collect(chungLu.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(chungLu.defaultInput))).toBe(
            JSON.stringify(collect(chungLu.defaultInput)),
        );
        const differentSeedsVary = [1, 2, 3, 4, 5].some((seed, i, all) => {
            const first = collect({ weights, seed }).at(-1)?.meta.edgeCount;
            const second = collect({ weights, seed: all[(i + 1) % all.length] }).at(-1)?.meta
                .edgeCount;
            return first !== second;
        });
        expect(differentSeedsVary).toBe(true);
    });
});
