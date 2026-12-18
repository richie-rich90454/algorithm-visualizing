import { describe, expect, it } from "vitest";
import mod from "./loopy-belief-propagation";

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

/** Exact marginals by enumerating every spin assignment. */
function exactMarginals(
    graph: Record<string, string[]>,
    fields: Record<string, number>,
    coupling: number,
): Record<string, number> {
    const adj = symmetric(graph);
    const labels = Object.keys(adj);
    const index = new Map(labels.map((l, i) => [l, i]));
    const edges: Array<[number, number]> = [];
    for (const u of labels)
        for (const v of adj[u])
            if (u < v) edges.push([index.get(u) as number, index.get(v) as number]);
    const plus = new Array(labels.length).fill(0);
    let z = 0;
    for (let mask = 0; mask < 1 << labels.length; mask++) {
        const spin = labels.map((_, i) => ((mask >> i) & 1 ? 1 : -1));
        let weight = 0;
        for (let i = 0; i < labels.length; i++) weight += (fields[labels[i]] ?? 0) * spin[i];
        for (const [u, v] of edges) weight += coupling * spin[u] * spin[v];
        const w = Math.exp(weight);
        z += w;
        for (let i = 0; i < labels.length; i++) if (spin[i] === 1) plus[i] += w;
    }
    const out: Record<string, number> = {};
    labels.forEach((l, i) => (out[l] = plus[i] / z));
    return out;
}

describe("Loopy Belief Propagation", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        expect(all.length).toBeLessThanOrEqual(1 + 1 + 8 * 6 + 1);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("matches exact marginals on a tree", () => {
        const graph = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] };
        const fields = { A: 0.4, B: -0.3, C: 0.2, D: 0.5 };
        const coupling = 0.8;
        const input = { graph, fields, coupling, iterations: 100, damping: 0.5, tolerance: 1e-10 };
        const beliefs = finalMeta(input, "beliefs") as Record<string, [number, number]>;
        const expected = exactMarginals(graph, fields, coupling);
        for (const [label, p] of Object.entries(expected)) {
            expect(beliefs[label][1]).toBeCloseTo(p, 6);
            expect(beliefs[label][0] + beliefs[label][1]).toBeCloseTo(1, 10);
        }
    });

    it("keeps every belief normalized on a graph with cycles", () => {
        const beliefs = finalMeta(mod.defaultInput, "beliefs") as Record<string, [number, number]>;
        for (const pair of Object.values(beliefs)) {
            expect(pair[0]).toBeGreaterThanOrEqual(0);
            expect(pair[1]).toBeGreaterThanOrEqual(0);
            expect(pair[0] + pair[1]).toBeCloseTo(1, 10);
        }
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "beliefs")).toEqual(
            finalMeta(mod.defaultInput, "beliefs"),
        );
        expect(finalMeta(mod.defaultInput, "sweep")).toBe(finalMeta(mod.defaultInput, "sweep"));
    });
});
