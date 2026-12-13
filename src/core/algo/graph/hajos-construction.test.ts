/**
 * hajos-construction.test.ts - Independent construction and chromatic-number
 * oracle, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hajos-construction";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function edgeSet(adjacency: Adj): Set<string> {
    const edges = new Set<string>();
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) continue;
            edges.add(u < v ? `${u}-${v}` : `${v}-${u}`);
        }
    }
    return edges;
}

function fromEdges(vertices: string[], edges: Set<string>): Adj {
    const adjacency: Adj = {};
    for (const v of vertices) adjacency[v] = [];
    for (const edge of edges) {
        const [a, b] = edge.split("-") as [string, string];
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    for (const v of vertices) adjacency[v] = [...new Set(adjacency[v])].sort();
    return adjacency;
}

/** Independent Hajós oracle: merge the two graphs by set operations. */
function hajosOracle(A: Adj, B: Adj, edgeA: [string, string], edgeB: [string, string]): Adj {
    const [u, v] = edgeA;
    const [x, y] = edgeB;
    const vertices = new Set([...verticesOf(A), ...verticesOf(B)]);
    const edges = new Set([...edgeSet(A), ...edgeSet(B)]);
    const key = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
    edges.delete(key(u, v));
    edges.delete(key(x, y));
    for (const edge of [...edges]) {
        const [a, b] = edge.split("-") as [string, string];
        if (a === x) edges.add(key(u, b));
        if (b === x) edges.add(key(u, a));
    }
    if (x !== u) {
        vertices.delete(x);
        for (const edge of [...edges]) {
            const [a, b] = edge.split("-") as [string, string];
            if (a === x || b === x) edges.delete(edge);
        }
    }
    edges.add(key(v, y));
    return fromEdges([...vertices].sort(), edges);
}

/** Independent exact chromatic number by bitmask DP over independent sets. */
function chromaticOracle(adjacency: Adj): number {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    if (n === 0) return 0;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const masks = vertices.map((v) => {
        let mask = 0;
        for (const w of adjacency[v] ?? []) mask |= 1 << (index.get(w) as number);
        return mask;
    });
    const full = (1 << n) - 1;
    const independent = new Array<boolean>(1 << n).fill(false);
    for (let mask = 0; mask <= full; mask += 1) {
        let ok = true;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0 && ((masks[i] ?? 0) & mask) !== 0) {
                ok = false;
                break;
            }
        }
        independent[mask] = ok;
    }
    const best = new Array<number>(1 << n).fill(Number.POSITIVE_INFINITY);
    best[0] = 0;
    for (let mask = 0; mask <= full; mask += 1) {
        const cost = best[mask] as number;
        if (!Number.isFinite(cost)) continue;
        const rest = full ^ mask;
        for (let sub = rest; sub > 0; sub = (sub - 1) & rest) {
            if (independent[sub]) best[mask | sub] = Math.min(best[mask | sub] as number, cost + 1);
        }
    }
    return best[full] as number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalGraph(frames: VisualFrame[]): Adj {
    const last = frames.at(-1) as VisualFrame;
    const vertices = last.entities.map((entity) => entity.label).sort();
    const edges = new Set(
        last.edges.map((edge) => {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            return a < b ? `${a}-${b}` : `${b}-${a}`;
        }),
    );
    return fromEdges(vertices, edges);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Hajós Construction", () => {
    it("matches an independent construction and chromatic oracle", () => {
        const cases: Array<{
            graphA: Adj;
            graphB: Adj;
            edgeA: [string, string];
            edgeB: [string, string];
        }> = [
            {
                graphA: {
                    A: ["B", "C", "D"],
                    B: ["A", "C", "D"],
                    C: ["A", "B", "D"],
                    D: ["A", "B", "C"],
                },
                graphB: {
                    E: ["F", "G", "H"],
                    F: ["E", "G", "H"],
                    G: ["E", "F", "H"],
                    H: ["E", "F", "G"],
                },
                edgeA: ["A", "B"] as [string, string],
                edgeB: ["E", "F"] as [string, string],
            },
            {
                graphA: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                graphB: { D: ["E", "F"], E: ["D", "F"], F: ["D", "E"] },
                edgeA: ["A", "B"] as [string, string],
                edgeB: ["D", "E"] as [string, string],
            },
            {
                graphA: { P: ["Q", "R"], Q: ["P", "R"], R: ["P", "Q"] },
                graphB: { S: ["T", "U"], T: ["S", "U"], U: ["S", "T"] },
                edgeA: ["P", "Q"] as [string, string],
                edgeB: ["S", "T"] as [string, string],
            },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            checkFrames(frames);
            const expected = hajosOracle(
                testCase.graphA,
                testCase.graphB,
                testCase.edgeA,
                testCase.edgeB,
            );
            const actual = finalGraph(frames);
            expect(edgeSet(actual)).toEqual(edgeSet(expected));
            const last = frames.at(-1) as VisualFrame;
            expect(last.meta["chromaticResult"]).toBe(chromaticOracle(expected));
            expect(chromaticOracle(expected)).toBeGreaterThanOrEqual(
                Math.max(chromaticOracle(testCase.graphA), chromaticOracle(testCase.graphB)),
            );
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
