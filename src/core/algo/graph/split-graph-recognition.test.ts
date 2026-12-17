import { describe, expect, it } from "vitest";
import mod from "./split-graph-recognition";

interface Frame {
    meta: Record<string, unknown>;
    entities: unknown[];
    edges: unknown[];
    layout: string;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalMeta(input: unknown, key: string): unknown {
    const all = frames(input);
    return all[all.length - 1].meta[key];
}

function bruteForceSplit(graph: Record<string, string[]>): boolean {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const adjacency = new Map(vertices.map((v) => [v, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            adjacency.get(u)?.add(v);
            adjacency.get(v)?.add(u);
        }
    }
    const n = vertices.length;
    for (let mask = 0; mask < 1 << n; mask++) {
        const clique: string[] = [];
        const independent: string[] = [];
        for (let i = 0; i < n; i++) (mask & (1 << i) ? clique : independent).push(vertices[i]);
        let ok = true;
        for (let i = 0; i < clique.length && ok; i++) {
            for (let j = i + 1; j < clique.length; j++) {
                if (!adjacency.get(clique[i])?.has(clique[j])) {
                    ok = false;
                    break;
                }
            }
        }
        for (let i = 0; i < independent.length && ok; i++) {
            for (let j = i + 1; j < independent.length; j++) {
                if (adjacency.get(independent[i])?.has(independent[j])) {
                    ok = false;
                    break;
                }
            }
        }
        if (ok) return true;
    }
    return false;
}

describe("Split Graph Recognition", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("matches brute force on a range of graphs", () => {
        const cases: Array<Record<string, string[]>> = [
            (mod.defaultInput as { graph: Record<string, string[]> }).graph,
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] }, // star
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] }, // path P4
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] }, // K4
            { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] }, // C4
            {
                A: ["B", "E"],
                B: ["A", "C"],
                C: ["B", "D"],
                D: ["C", "E"],
                E: ["D", "A"],
            }, // C5
            { A: [], B: [], C: [] }, // empty
        ];
        for (const graph of cases) {
            const all = frames({ graph });
            expect(all[all.length - 1].meta.isSplit).toBe(bruteForceSplit(graph));
        }
    });

    it("returns a valid partition when it says split", () => {
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const adjacency = new Map<string, Set<string>>();
        for (const [u, neighbors] of Object.entries(graph)) {
            if (!adjacency.has(u)) adjacency.set(u, new Set());
            for (const v of neighbors) {
                adjacency.get(u)?.add(v);
                if (!adjacency.has(v)) adjacency.set(v, new Set());
                adjacency.get(v)?.add(u);
            }
        }
        const clique = String(finalMeta(mod.defaultInput, "clique")).split(",").filter(Boolean);
        const independent = String(finalMeta(mod.defaultInput, "independent"))
            .split(",")
            .filter(Boolean);
        expect(finalMeta(mod.defaultInput, "isSplit")).toBe(true);
        for (let i = 0; i < clique.length; i++) {
            for (let j = i + 1; j < clique.length; j++) {
                expect(adjacency.get(clique[i])?.has(clique[j])).toBe(true);
            }
        }
        for (let i = 0; i < independent.length; i++) {
            for (let j = i + 1; j < independent.length; j++) {
                expect(adjacency.get(independent[i])?.has(independent[j])).toBe(false);
            }
        }
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "clique")).toBe(finalMeta(mod.defaultInput, "clique"));
        expect(finalMeta(mod.defaultInput, "isSplit")).toBe(finalMeta(mod.defaultInput, "isSplit"));
    });
});
