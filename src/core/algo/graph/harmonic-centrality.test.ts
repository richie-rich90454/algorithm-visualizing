import { describe, expect, it } from "vitest";
import mod from "./harmonic-centrality";

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ state: string }>;
    edges: unknown[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function symmetric(graph: Record<string, string[]>): Record<string, string[]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const sets = new Map(labels.map((l) => [l, new Set<string>()]));
    for (const [u, ns] of Object.entries(graph)) {
        for (const v of ns) {
            if (u === v || !sets.has(v)) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    const out: Record<string, string[]> = {};
    for (const l of labels) out[l] = [...(sets.get(l) as Set<string>)].sort();
    return out;
}

/** Independent oracle: BFS from each source and sum reciprocal distances. */
function bruteScores(graph: Record<string, string[]>): Record<string, number> {
    const adj = symmetric(graph);
    const scores: Record<string, number> = {};
    for (const s of Object.keys(adj)) {
        const dist = new Map<string, number>([[s, 0]]);
        const queue = [s];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adj[u]) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) as number) + 1);
                    queue.push(v);
                }
            }
        }
        let total = 0;
        for (const [v, d] of dist) if (v !== s) total += 1 / d;
        scores[s] = total;
    }
    return scores;
}

function star(leaves: number): Record<string, string[]> {
    const graph: Record<string, string[]> = { A: [] };
    for (let i = 0; i < leaves; i++) {
        const leaf = `L${i}`;
        graph[leaf] = ["A"];
        graph.A.push(leaf);
    }
    return graph;
}

describe("Harmonic Centrality", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("matches an independent BFS oracle on the default graph", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const expected = bruteScores(graph);
        const labels = String(finalMeta(mod.defaultInput, "labels")).split(",");
        const scores = finalMeta(mod.defaultInput, "scores") as number[];
        labels.forEach((label, i) => expect(scores[i]).toBeCloseTo(expected[label], 12));
    });

    it("gives the center degree and each leaf 1 + (leaves - 1) / 2 on a star", () => {
        const graph = star(5);
        const labels = String(finalMeta({ graph }, "labels")).split(",");
        const scores = finalMeta({ graph }, "scores") as number[];
        const byLabel = new Map(labels.map((l, i) => [l, scores[i]]));
        expect(byLabel.get("A")).toBeCloseTo(5, 12);
        expect(byLabel.get("L0")).toBeCloseTo(1 + 4 / 2, 12);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "scores")).toEqual(
            finalMeta(mod.defaultInput, "scores"),
        );
        expect(finalMeta(mod.defaultInput, "ranking")).toBe(finalMeta(mod.defaultInput, "ranking"));
    });

    it("only uses known node states", () => {
        const states = new Set([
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
        for (const frame of frames(mod.defaultInput)) {
            for (const entity of frame.entities) expect(states.has(entity.state)).toBe(true);
        }
    });
});
