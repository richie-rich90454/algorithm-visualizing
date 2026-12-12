import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import rankWidthExact from "./rank-width-exact";

const VALID_STATES = new Set([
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

/**
 * Independent oracle: enumerate every binary tree on the leaves explicitly
 * (no subset DP) and keep the smallest maximum cut-rank.
 */
function referenceRankWidth(n: number, edges: Array<[number, number]>): number {
    const adj = Array<number>(n).fill(0);
    for (const [u, v] of edges) {
        adj[u] = (adj[u] ?? 0) | (1 << v);
        adj[v] = (adj[v] ?? 0) | (1 << u);
    }
    const full = (1 << n) - 1;
    const cutrank = (mask: number): number => {
        const rows: number[] = [];
        let rank = 0;
        for (let u = 0; u < n; u += 1) {
            if ((mask & (1 << u)) === 0) {
                continue;
            }
            let row = (adj[u] ?? 0) & (full ^ mask);
            for (const pivotRow of rows) {
                const pivot = 31 - Math.clz32(pivotRow);
                if ((row >> pivot) & 1) {
                    row ^= pivotRow;
                }
            }
            if (row !== 0) {
                rows.push(row);
                rank += 1;
            }
        }
        return rank;
    };
    const enumerate = (leaves: number[]): number[] => {
        if (leaves.length <= 1) {
            return [0];
        }
        const first = leaves[0] as number;
        const rest = leaves.slice(1);
        const widths: number[] = [];
        for (let sub = 0; sub < 1 << rest.length; sub += 1) {
            const a = [first];
            const b: number[] = [];
            for (let i = 0; i < rest.length; i += 1) {
                if (sub & (1 << i)) {
                    a.push(rest[i] as number);
                } else {
                    b.push(rest[i] as number);
                }
            }
            if (b.length === 0) {
                continue;
            }
            const maskA = a.reduce((m, v) => m | (1 << v), 0);
            const cross = cutrank(maskA);
            for (const left of enumerate(a)) {
                for (const right of enumerate(b)) {
                    widths.push(Math.max(cross, left, right));
                }
            }
        }
        return widths;
    };
    const all = enumerate(Array.from({ length: n }, (_, i) => i));
    return Math.min(...all);
}

function graphFrom(n: number, edges: Array<[number, number]>): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) {
        graph[`v${i}`] = [];
    }
    for (const [u, v] of edges) {
        graph[`v${u}`]?.push(`v${v}`);
        graph[`v${v}`]?.push(`v${u}`);
    }
    return graph;
}

function collect(input: unknown): VisualFrame[] {
    return [...rankWidthExact.run(input)];
}

function finalRank(frames: VisualFrame[]): number {
    return frames[frames.length - 1]?.meta.rankWidth as number;
}

describe("Exact Rank-Width", () => {
    it("matches exhaustive tree enumeration on random small graphs", () => {
        let seed = 24680;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 2 + (rand() % 4);
            const edges: Array<[number, number]> = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([u, v]);
                    }
                }
            }
            const frames = collect({ graph: graphFrom(n, edges) });
            expect(finalRank(frames)).toBe(referenceRankWidth(n, edges));
        }
    });

    it("gives the known values for complete graphs, paths, cycles, and matchings", () => {
        const complete = graphFrom(5, [
            [0, 1],
            [0, 2],
            [0, 3],
            [0, 4],
            [1, 2],
            [1, 3],
            [1, 4],
            [2, 3],
            [2, 4],
            [3, 4],
        ]);
        const path = graphFrom(5, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
        ]);
        const cycle = graphFrom(5, [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 0],
        ]);
        const matching = graphFrom(6, [
            [0, 1],
            [2, 3],
            [4, 5],
        ]);
        expect(finalRank(collect({ graph: complete }))).toBe(1);
        expect(finalRank(collect({ graph: path }))).toBe(1);
        expect(finalRank(collect({ graph: cycle }))).toBe(2);
        expect(finalRank(collect({ graph: matching }))).toBe(1);
    });

    it("emits a valid decomposition tree whose every split respects the answer", () => {
        const frames = collect(rankWidthExact.defaultInput);
        const last = frames[frames.length - 1];
        const answer = last?.meta.rankWidth as number;
        const decomposition = last?.meta.decomposition as string[];
        expect(decomposition.length).toBeGreaterThan(0);

        const labels = ["A", "B", "C", "D", "E"];
        const graph = (rankWidthExact.defaultInput as { graph: Record<string, string[]> }).graph;
        const adj = Array<number>(labels.length).fill(0);
        labels.forEach((u, i) => {
            for (const v of graph[u] ?? []) {
                const j = labels.indexOf(v);
                if (j >= 0) {
                    adj[i] = (adj[i] ?? 0) | (1 << j);
                }
            }
        });
        const full = (1 << labels.length) - 1;
        const cutrank = (mask: number): number => {
            const basis = new Map<number, number>();
            for (let u = 0; u < labels.length; u += 1) {
                if ((mask & (1 << u)) === 0) {
                    continue;
                }
                let row = (adj[u] ?? 0) & (full ^ mask);
                while (row !== 0) {
                    const pivot = 31 - Math.clz32(row);
                    const existing = basis.get(pivot);
                    if (existing === undefined) {
                        basis.set(pivot, row);
                        break;
                    }
                    row ^= existing;
                }
            }
            return basis.size;
        };

        const children = new Map<number, number[]>();
        for (const edge of decomposition) {
            const [from, to] = edge.split(">");
            const parent = Number((from ?? "").replace("node-", ""));
            const child = Number((to ?? "").replace("node-", ""));
            const bucket = children.get(parent) ?? [];
            bucket.push(child);
            children.set(parent, bucket);
        }
        const leaves: number[] = [];
        const walk = (mask: number): void => {
            const kids = children.get(mask) ?? [];
            if (kids.length === 0) {
                leaves.push(mask);
                return;
            }
            expect(cutrank(mask)).toBeLessThanOrEqual(answer);
            for (const kid of kids) {
                walk(kid);
            }
        };
        walk(full);
        expect(new Set(leaves).size).toBe(labels.length);
        expect(leaves.every((leaf) => (leaf & (leaf - 1)) === 0)).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(rankWidthExact.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(["graph", "tree"]).toContain(frame.layout);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(rankWidthExact.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(rankWidthExact.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(rankWidthExact.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(rankWidthExact.defaultInput))).toBe(
            JSON.stringify(collect(rankWidthExact.defaultInput)),
        );
    });
});
