import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import subgraphCentrality from "./subgraph-centrality";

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

/** Independent oracle: plain truncated Taylor series with no early exit. */
function referenceCentrality(graph: Record<string, string[]>): Record<string, number> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i]));
    const a = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            a[i]![j] = 1;
            a[j]![i] = 1;
        }
    }
    let term: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    let sum: number[][] = term.map((row) => [...row]);
    for (let k = 1; k <= 60; k += 1) {
        const next = Array.from({ length: n }, () => Array<number>(n).fill(0));
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                let total = 0;
                for (let q = 0; q < n; q += 1) {
                    total += (term[i]![q] as number) * (a[q]![j] as number);
                }
                next[i]![j] = total / k;
            }
        }
        term = next;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                sum[i]![j] = (sum[i]![j] as number) + (term[i]![j] as number);
            }
        }
    }
    return Object.fromEntries(labels.map((label, i) => [label, sum[i]![i] as number]));
}

function collect(input: unknown): VisualFrame[] {
    return [...subgraphCentrality.run(input)];
}

describe("Subgraph Centrality", () => {
    it("matches an independent Taylor-series oracle", () => {
        const graph = (subgraphCentrality.defaultInput as { graph: Record<string, string[]> })
            .graph;
        const expected = referenceCentrality(graph);
        const frames = collect(subgraphCentrality.defaultInput);
        const last = frames[frames.length - 1];
        const actual = last?.meta.centrality as Record<string, number>;
        for (const [label, value] of Object.entries(expected)) {
            expect(actual[label] as number).toBeCloseTo(value, 9);
        }
    });

    it("gives every vertex centrality 1 on an edgeless graph", () => {
        const frames = collect({ graph: { A: [], B: [], C: [] } });
        const last = frames[frames.length - 1];
        const actual = last?.meta.centrality as Record<string, number>;
        for (const value of Object.values(actual)) {
            expect(value).toBeCloseTo(1, 12);
        }
        expect(last?.meta.estradaIndex as number).toBeCloseTo(3, 12);
    });

    it("keeps the Estrada index equal to the sum of the centralities", () => {
        const frames = collect(subgraphCentrality.defaultInput);
        const last = frames[frames.length - 1];
        const actual = last?.meta.centrality as Record<string, number>;
        const total = Object.values(actual).reduce((a, b) => a + b, 0);
        expect(last?.meta.estradaIndex as number).toBeCloseTo(total, 12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(subgraphCentrality.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(
                subgraphCentrality.pseudocode!.length,
            );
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
        expect(lines.size).toBe(subgraphCentrality.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(subgraphCentrality.defaultInput).length;
        expect(count).toBeLessThan(500);
        expect(JSON.stringify(collect(subgraphCentrality.defaultInput))).toBe(
            JSON.stringify(collect(subgraphCentrality.defaultInput)),
        );
    });
});
