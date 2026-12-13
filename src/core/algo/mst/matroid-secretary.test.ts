/**
 * matroid-secretary.test.ts – Independence, threshold and optimality-bound checks.
 */

import { describe, expect, it } from "vitest";
import matroidSecretary from "./matroid-secretary";

interface Graph {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const graph = matroidSecretary.defaultInput as Graph;

const forestValue = (indices: number[]): number => {
    const parent = graph.vertices.map((_, index) => index);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
    let total = 0;
    for (const index of indices) {
        const [from, to, value] = graph.edges[index] ?? ["A", "B", 0];
        const a = find(graph.vertices.indexOf(from));
        const b = find(graph.vertices.indexOf(to));
        if (a !== b) {
            parent[b] = a;
            total += value;
        }
    }
    return total;
};

const isForest = (indices: number[]): boolean => {
    const parent = graph.vertices.map((_, index) => index);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
    for (const index of indices) {
        const [from, to] = graph.edges[index] ?? ["A", "B", 0];
        const a = find(graph.vertices.indexOf(from));
        const b = find(graph.vertices.indexOf(to));
        if (a === b) {
            return false;
        }
        parent[b] = a;
    }
    return true;
};

const offlineOptimum = (): number => {
    const order = graph.edges
        .map((_, index) => index)
        .sort((a, b) => (graph.edges[b]?.[2] ?? 0) - (graph.edges[a]?.[2] ?? 0));
    const parent = graph.vertices.map((_, index) => index);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
    let total = 0;
    for (const index of order) {
        const [from, to, value] = graph.edges[index] ?? ["A", "B", 0];
        const a = find(graph.vertices.indexOf(from));
        const b = find(graph.vertices.indexOf(to));
        if (a !== b) {
            parent[b] = a;
            total += value;
        }
    }
    return total;
};

const collect = () => [...matroidSecretary.run(matroidSecretary.defaultInput)];

describe("MatroidSecretary", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = matroidSecretary.pseudocode?.length ?? 0;
        frames.forEach((frame, step) => {
            expect(frame.stepNumber).toBe(step);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("graph");
        });
    });

    it("keeps the accepted set independent and never beats the offline optimum", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const accepted = last?.meta.accepted as number[];
        expect(isForest(accepted)).toBe(true);
        expect(last?.meta.acceptedValue).toBe(forestValue(accepted));
        expect(last?.meta.acceptedValue as number).toBeLessThanOrEqual(offlineOptimum());
        expect(accepted.length).toBeGreaterThan(0);
    });

    it("uses the sample threshold and follows the acceptance rule", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const threshold = last?.meta.threshold as number;
        const sampleBasis = last?.meta.sampleBasis as number[];

        const expectedThreshold = Math.min(
            ...sampleBasis.map((index) => graph.edges[index]?.[2] ?? Infinity),
        );
        expect(threshold).toBe(expectedThreshold);

        const accepted = new Set(last?.meta.accepted as number[]);
        const sampleSize = Math.floor(graph.edges.length / 2);
        const chosen: number[] = [];
        for (let index = sampleSize; index < graph.edges.length; index += 1) {
            const [from, to, value] = graph.edges[index] ?? ["A", "B", 0];
            const independent = isForest([...chosen, index]);
            const shouldAccept = independent && value >= threshold && from !== to;
            // isForest([...chosen, index]) already rejects cycles, so it matches
            // the module's independent-and-above-threshold rule.
            expect(accepted.has(index)).toBe(shouldAccept);
            if (shouldAccept) {
                chosen.push(index);
            }
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((matroidSecretary.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.edges.map((e) => `${e.id}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
