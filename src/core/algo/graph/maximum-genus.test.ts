import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maximum-genus";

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

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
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
}

interface Graph {
    labels: string[];
    edges: Array<[number, number]>;
}

const normalize = (adj: Record<string, string[]>): Graph => {
    const set = new Set<string>();
    for (const [from, tos] of Object.entries(adj)) {
        for (const to of tos) {
            set.add(from < to ? `${from}-${to}` : `${to}-${from}`);
        }
    }
    const labels = [...new Set([...set].flatMap((pair) => pair.split("-")))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const edges = [...set]
        .map((pair) => {
            const [a, b] = pair.split("-") as [string, string];
            return [index.get(a)!, index.get(b)!] as [number, number];
        })
        .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return { labels, edges };
};

/** Decode a Pruefer sequence into the edge set of a labeled tree. */
function decodePruefer(sequence: number[], n: number): Array<[number, number]> {
    const degree = new Array<number>(n).fill(1);
    for (const value of sequence) {
        degree[value] = (degree[value] ?? 1) + 1;
    }
    const edges: Array<[number, number]> = [];
    for (const value of sequence) {
        let leaf = 0;
        while ((degree[leaf] ?? 0) !== 1) {
            leaf += 1;
        }
        edges.push([Math.min(leaf, value), Math.max(leaf, value)]);
        degree[leaf] = 0;
        degree[value] = (degree[value] ?? 1) - 1;
    }
    const left = degree.map((d, i) => (d === 1 ? i : -1)).filter((i) => i >= 0);
    if (left.length === 2) {
        edges.push([Math.min(left[0]!, left[1]!), Math.max(left[0]!, left[1]!)]);
    }
    return edges;
}

/** Independent deficiency and maximum genus by enumerating all labeled trees. */
function reference(graph: Graph): { deficiency: number; genus: number } {
    const n = graph.labels.length;
    const edgeKeys = new Set(graph.edges.map(([a, b]) => `${a}-${b}`));
    let bestOdd = Number.POSITIVE_INFINITY;
    let bestGenus = 0;
    const sequences: number[][] = [[]];
    if (n >= 2) {
        sequences.length = 0;
        const total = Math.pow(n, Math.max(0, n - 2));
        for (let code = 0; code < total; code += 1) {
            let value = code;
            const sequence: number[] = [];
            for (let i = 0; i < n - 2; i += 1) {
                sequence.push(value % n);
                value = Math.floor(value / n);
            }
            sequences.push(sequence);
        }
    }
    for (const sequence of sequences) {
        const tree = decodePruefer(sequence, n);
        if (!tree.every(([a, b]) => edgeKeys.has(`${a}-${b}`))) {
            continue;
        }
        const treeKeys = new Set(tree.map(([a, b]) => `${a}-${b}`));
        const remaining = graph.edges.filter(([a, b]) => !treeKeys.has(`${a}-${b}`));
        const parent = Array.from({ length: n }, (_, i) => i);
        const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
        for (const [a, b] of remaining) {
            parent[find(a)] = find(b);
        }
        const counts = new Map<number, number>();
        for (let v = 0; v < n; v += 1) {
            counts.set(find(v), 0);
        }
        for (const [a] of remaining) {
            const root = find(a);
            counts.set(root, (counts.get(root) ?? 0) + 1);
        }
        const values = [...counts.values()];
        const odd = values.filter((value) => value % 2 === 1).length;
        const genus = values.reduce((sum, value) => sum + Math.floor(value / 2), 0);
        if (odd < bestOdd) {
            bestOdd = odd;
            bestGenus = genus;
        }
    }
    return { deficiency: bestOdd, genus: bestGenus };
}

const CASES: Record<string, Record<string, string[]>> = {
    K4: { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
    C4: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] },
    path4: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    k23: { A: ["C", "D", "E"], B: ["C", "D", "E"], C: ["A", "B"], D: ["A", "B"], E: ["A", "B"] },
};

describe("Maximum Genus (Xuong Tree)", () => {
    it("matches the independent Pruefer-tree oracle", () => {
        for (const graph of Object.values(CASES)) {
            const frames = [...mod.run({ graph })];
            checkFrames(frames);
            const final = frames.at(-1)!;
            const expected = reference(normalize(graph));
            expect(final.meta["maximumGenus"]).toBe(expected.genus);
            expect(final.meta["deficiency"]).toBe(expected.deficiency);
        }
    });

    it("reports genus 1 for K4 and genus 0 for a tree", () => {
        expect([...mod.run({ graph: CASES.K4 })].at(-1)!.meta["maximumGenus"]).toBe(1);
        expect([...mod.run({ graph: CASES.path4 })].at(-1)!.meta["maximumGenus"]).toBe(0);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
