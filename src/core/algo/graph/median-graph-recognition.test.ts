import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import medianGraph from "./median-graph-recognition";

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

/** Independent oracle: connected, and every triple has exactly one common median. */
function referenceMedian(graph: Record<string, string[]>): boolean {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            if (i !== j) {
                adj[i]!.add(j);
                adj[j]!.add(i);
            }
        }
    }
    const dist = Array.from({ length: n }, () => Array<number>(n).fill(Infinity));
    for (let s = 0; s < n; s += 1) {
        dist[s]![s] = 0;
        const queue = [s];
        while (queue.length > 0) {
            const v = queue.shift() as number;
            for (const w of adj[v]!) {
                if (dist[s]![w] === Infinity) {
                    dist[s]![w] = (dist[s]![v] as number) + 1;
                    queue.push(w);
                }
            }
        }
    }
    if (labels.some((_, i) => dist[0]![i] === Infinity)) {
        return false;
    }
    for (let a = 0; a < n; a += 1) {
        for (let b = a + 1; b < n; b += 1) {
            for (let c = b + 1; c < n; c += 1) {
                let medians = 0;
                for (let x = 0; x < n; x += 1) {
                    const onAll =
                        dist[a]![x]! + dist[x]![b]! === dist[a]![b]! &&
                        dist[b]![x]! + dist[x]![c]! === dist[b]![c]! &&
                        dist[c]![x]! + dist[x]![a]! === dist[c]![a]!;
                    if (onAll) {
                        medians += 1;
                    }
                }
                if (medians !== 1) {
                    return false;
                }
            }
        }
    }
    return true;
}

function collect(input: unknown): VisualFrame[] {
    return [...medianGraph.run(input)];
}

describe("Median Graph Recognition", () => {
    it("matches the independent oracle on the default graph", () => {
        const graph = (medianGraph.defaultInput as { graph: Record<string, string[]> }).graph;
        const frames = collect(medianGraph.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta.medianGraph).toBe(referenceMedian(graph));
    });

    it("accepts trees, grids, and squares but rejects odd cycles and dense graphs", () => {
        const cases: Array<[Record<string, string[]>, boolean]> = [
            [{ A: ["B"], B: ["C"], C: ["D"] }, true],
            [{ A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] }, true],
            [{ A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] }, true],
            [
                {
                    A: ["B", "D"],
                    B: ["A", "C", "E"],
                    C: ["B", "F"],
                    D: ["A", "E"],
                    E: ["D", "B", "F"],
                    F: ["E", "C"],
                },
                true,
            ],
            [{ A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] }, false],
            [
                {
                    A: ["B", "C", "D"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                },
                false,
            ],
            [
                {
                    A: ["B", "D"],
                    B: ["A", "C"],
                    C: ["B", "D", "E"],
                    D: ["C", "A", "E"],
                    E: ["D", "C"],
                },
                false,
            ],
        ];
        for (const [graph, expected] of cases) {
            expect(referenceMedian(graph)).toBe(expected);
            const frames = collect({ graph });
            const last = frames[frames.length - 1];
            expect(last?.meta.medianGraph).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(medianGraph.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(medianGraph.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(medianGraph.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(medianGraph.defaultInput).length;
        expect(count).toBeLessThan(1000);
        expect(JSON.stringify(collect(medianGraph.defaultInput))).toBe(
            JSON.stringify(collect(medianGraph.defaultInput)),
        );
    });
});
