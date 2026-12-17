import { describe, expect, it } from "vitest";
import currentFlow from "./current-flow-betweenness";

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

const TREE_VERTICES = [0, 1, 2];
const TREE_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
];

/** Independent oracle on a tree: each pair pushes a unit along the unique path. */
function treeOracle(): Record<string, number> {
    const adjacency = new Map<number, number[]>(TREE_VERTICES.map((v) => [v, []]));
    for (const [a, b] of TREE_EDGES) {
        adjacency.get(a)!.push(b);
        adjacency.get(b)!.push(a);
    }
    const score = new Map<number, number>(TREE_VERTICES.map((v) => [v, 0]));
    for (let s = 0; s < TREE_VERTICES.length; s += 1) {
        for (let t = s + 1; t < TREE_VERTICES.length; t += 1) {
            const parent = new Map<number, number>([[s, -1]]);
            const queue = [s];
            for (let head = 0; head < queue.length; head += 1) {
                for (const next of adjacency.get(queue[head]!)!) {
                    if (!parent.has(next)) {
                        parent.set(next, queue[head]!);
                        queue.push(next);
                    }
                }
            }
            const path: number[] = [];
            let node = t;
            while (node !== -1) {
                path.push(node);
                node = parent.get(node)!;
            }
            for (const vertex of path) {
                const endpoint = vertex === s || vertex === t;
                score.set(vertex, (score.get(vertex) ?? 0) + (endpoint ? 0.5 : 1));
            }
        }
    }
    const result: Record<string, number> = {};
    for (const [vertex, value] of score) result[vertex] = value;
    return result;
}

function frames(input: unknown = currentFlow.defaultInput) {
    return [...currentFlow.run(input)];
}

describe("CurrentFlowBetweenness", () => {
    it("matches the path-counting oracle on a tree", () => {
        const all = frames({ vertices: TREE_VERTICES, edges: TREE_EDGES });
        const last = all[all.length - 1]!;
        const scores = last.meta.betweenness as Record<string, number>;
        const oracle = treeOracle();
        for (const vertex of TREE_VERTICES) {
            expect(scores[String(vertex)]!).toBeCloseTo(oracle[String(vertex)]!, 3);
        }
    });

    it("reports the current on an edge stored with unsorted endpoints", () => {
        const all = frames({ vertices: [0, 1, 2], edges: [[1, 0], [1, 2]] });
        const withPair = all.filter((frame) => frame.meta.pair === "0-2").pop()!;
        // One unit flows 0 -> 1 -> 2, so edge {0,1} carries -1 as stored 1 -> 0.
        const currents = withPair.meta.currents as Record<string, number>;
        expect(currents["1-0"]!).toBeCloseTo(-1, 6);
        expect(currents["1-2"]!).toBeCloseTo(1, 6);
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = currentFlow.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < currentFlow.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
