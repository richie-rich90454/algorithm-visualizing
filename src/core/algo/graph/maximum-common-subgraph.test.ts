import { describe, expect, it } from "vitest";
import mod from "./maximum-common-subgraph";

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

function prepare(graph: Record<string, string[]>): { labels: string[]; adj: Array<Set<number>> } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((v, i) => [v, i]));
    const adj = labels.map(() => new Set<number>());
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            if (a === b) continue;
            adj[a].add(b);
            adj[b].add(a);
        }
    }
    return { labels, adj };
}

/** Exhaustive: every subset of G1 vertices against every injection into G2. */
function bruteForceMCIS(g1: Record<string, string[]>, g2: Record<string, string[]>): number {
    const left = prepare(g1);
    const right = prepare(g2);
    const n1 = left.labels.length;
    const n2 = right.labels.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n1; mask++) {
        const subset: number[] = [];
        for (let i = 0; i < n1; i++) if (mask & (1 << i)) subset.push(i);
        if (subset.length <= best) continue;
        const assign = new Array<number>(subset.length).fill(-1);
        const used = new Set<number>();
        const compatible = (): boolean => {
            for (let a = 0; a < subset.length; a++) {
                for (let b = a + 1; b < subset.length; b++) {
                    if (
                        left.adj[subset[a]].has(subset[b]) !== right.adj[assign[a]].has(assign[b])
                    ) {
                        return false;
                    }
                }
            }
            return true;
        };
        const permute = (idx: number): boolean => {
            if (idx === subset.length) {
                if (!compatible()) return false;
                best = subset.length;
                return true;
            }
            for (let j = 0; j < n2; j++) {
                if (used.has(j)) continue;
                assign[idx] = j;
                used.add(j);
                if (permute(idx + 1)) return true;
                used.delete(j);
            }
            return false;
        };
        permute(0);
    }
    return best;
}

describe("Maximum Common Subgraph", () => {
    it("emits graph frames and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
        }
    });

    it("matches brute force on several graph pairs", () => {
        const cases: Array<[Record<string, string[]>, Record<string, string[]>]> = [
            [
                (mod.defaultInput as { graph1: Record<string, string[]> }).graph1,
                (mod.defaultInput as { graph2: Record<string, string[]> }).graph2,
            ],
            [
                { A: ["B"], B: ["A", "C"], C: ["B"] },
                { X: ["Y"], Y: ["X", "Z"], Z: ["Y"] },
            ],
            [
                { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
                { P: ["Q"], Q: ["P", "R"], R: ["Q", "S"], S: ["R", "P"] },
            ],
            [
                { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
                { P: ["Q"], Q: ["P", "R"], R: ["Q", "S"], S: ["R", "P"] },
            ],
            [
                { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
                { P: ["Q", "S"], Q: ["P", "R"], R: ["Q", "S"], S: ["R", "P"] },
            ],
            [
                { A: ["B"], B: ["A"], C: ["D"], D: ["C"] },
                { P: ["Q"], Q: ["P", "R"], R: ["Q", "S"], S: ["R"] },
            ],
        ];
        for (const [g1, g2] of cases) {
            const all = frames({ graph1: g1, graph2: g2 });
            expect(all[all.length - 1].meta.size).toBe(bruteForceMCIS(g1, g2));
        }
    });

    it("the reported mapping is induced-compatible and injective", () => {
        const g1 = (mod.defaultInput as { graph1: Record<string, string[]> }).graph1;
        const g2 = (mod.defaultInput as { graph2: Record<string, string[]> }).graph2;
        const left = prepare(g1);
        const right = prepare(g2);
        const mapping = String(finalMeta(mod.defaultInput, "mapping"));
        const seen = new Set<string>();
        const pairs: Array<[number, number]> = [];
        for (const part of mapping.split(",")) {
            if (part.length === 0) continue;
            const [a, b] = part.split("→");
            const ia = left.labels.indexOf(a);
            const ib = right.labels.indexOf(b);
            expect(ia).toBeGreaterThanOrEqual(0);
            expect(ib).toBeGreaterThanOrEqual(0);
            expect(seen.has(b)).toBe(false);
            seen.add(b);
            pairs.push([ia, ib]);
        }
        for (let x = 0; x < pairs.length; x++) {
            for (let y = x + 1; y < pairs.length; y++) {
                expect(left.adj[pairs[x][0]].has(pairs[y][0])).toBe(
                    right.adj[pairs[x][1]].has(pairs[y][1]),
                );
            }
        }
        expect(Number(finalMeta(mod.defaultInput, "size"))).toBe(4);
    });

    it("is deterministic", () => {
        expect(finalMeta(mod.defaultInput, "mapping")).toBe(finalMeta(mod.defaultInput, "mapping"));
        expect(finalMeta(mod.defaultInput, "size")).toBe(finalMeta(mod.defaultInput, "size"));
    });
});
