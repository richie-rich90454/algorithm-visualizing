/**
 * minimum-pseudoforest.test.ts – Brute-force oracle, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import minimumPseudoforest from "./minimum-pseudoforest";

interface Graph {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const graph = minimumPseudoforest.defaultInput as Graph;

/** A subset is a pseudoforest iff every component has at most one cycle. */
const isPseudoforest = (subset: number[]): boolean => {
    const parent = graph.vertices.map((_, index) => index);
    const verticesIn = graph.vertices.map(() => 1);
    const edgesIn = graph.vertices.map(() => 0);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
    for (const index of subset) {
        const [from, to] = graph.edges[index] ?? ["A", "B", 0];
        const a = find(graph.vertices.indexOf(from));
        const b = find(graph.vertices.indexOf(to));
        if (a === b) {
            edgesIn[a] = (edgesIn[a] ?? 0) + 1;
        } else {
            parent[b] = a;
            verticesIn[a] = (verticesIn[a] ?? 0) + (verticesIn[b] ?? 0);
            edgesIn[a] = (edgesIn[a] ?? 0) + (edgesIn[b] ?? 0) + 1;
        }
    }
    return graph.vertices.every((_, index) => {
        if (find(index) !== index) {
            return true;
        }
        return (edgesIn[index] ?? 0) <= (verticesIn[index] ?? 0);
    });
};

const oracle = (): { size: number; weight: number } => {
    let size = -1;
    let weight = Infinity;
    for (let mask = 0; mask < 1 << graph.edges.length; mask += 1) {
        const subset: number[] = [];
        for (let bit = 0; bit < graph.edges.length; bit += 1) {
            if (mask & (1 << bit)) {
                subset.push(bit);
            }
        }
        if (!isPseudoforest(subset)) {
            continue;
        }
        const total = subset.reduce((sum, index) => sum + (graph.edges[index]?.[2] ?? 0), 0);
        if (subset.length > size || (subset.length === size && total < weight)) {
            size = subset.length;
            weight = total;
        }
    }
    return { size, weight };
};

const collect = () => [...minimumPseudoforest.run(minimumPseudoforest.defaultInput)];

describe("MinimumPseudoforest", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(3);
        const lineCount = minimumPseudoforest.pseudocode?.length ?? 0;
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

    it("matches the brute-force matroid oracle and is maximal", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const accepted = last?.meta.acceptedEdges as number[];
        const expected = oracle();
        expect(accepted.length).toBe(expected.size);
        expect(last?.meta.totalWeight).toBe(expected.weight);
        expect(isPseudoforest(accepted)).toBe(true);

        const all = graph.edges.map((_, index) => index);
        for (const index of all) {
            if (!accepted.includes(index)) {
                expect(isPseudoforest([...accepted, index])).toBe(false);
            }
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((minimumPseudoforest.pseudocode ?? []).map((_, index) => index));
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
