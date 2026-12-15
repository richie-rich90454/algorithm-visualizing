/**
 * bremer-support.test.ts - Independent Prufer enumeration oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./bremer-support";

interface Input {
    taxa: string[];
    states: Record<string, number[]>;
    clade: string[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Adj = number[][];

/** Enumerate every unrooted binary tree by filtering all Prufer decodings. */
function enumerateBinary(n: number): Adj[] {
    const V = 2 * n - 2;
    const seqLen = V - 2;
    const total = V ** seqLen;
    const unique = new Map<string, Adj>();
    for (let code = 0; code < total; code += 1) {
        const seq: number[] = [];
        let x = code;
        for (let i = 0; i < seqLen; i += 1) {
            seq.push(x % V);
            x = Math.floor(x / V);
        }
        const degree = new Array<number>(V).fill(1);
        for (const s of seq) degree[s] += 1;
        const used = new Array<boolean>(V).fill(false);
        const adj: Adj = Array.from({ length: V }, () => []);
        for (const s of seq) {
            let leaf = -1;
            for (let i = 0; i < V; i += 1) {
                if (!used[i] && degree[i] === 1) {
                    leaf = i;
                    break;
                }
            }
            used[leaf] = true;
            degree[leaf] -= 1;
            degree[s] -= 1;
            adj[leaf]!.push(s);
            adj[s]!.push(leaf);
        }
        const rest: number[] = [];
        for (let i = 0; i < V; i += 1) if (!used[i]) rest.push(i);
        adj[rest[0] as number]!.push(rest[1] as number);
        adj[rest[1] as number]!.push(rest[0] as number);

        let ok = true;
        for (let i = 0; i < n; i += 1) if ((adj[i] ?? []).length !== 1) ok = false;
        for (let i = n; i < V; i += 1) if ((adj[i] ?? []).length !== 3) ok = false;
        if (!ok) continue;

        const splits: string[] = [];
        for (let u = 0; u < V; u += 1) {
            for (const v of adj[u] ?? []) {
                if (u >= v) continue;
                const side = new Set<number>();
                const stack = [u];
                const seen = new Set<number>([v]);
                while (stack.length > 0) {
                    const node = stack.pop() as number;
                    if (seen.has(node)) continue;
                    seen.add(node);
                    if (node < n) side.add(node);
                    for (const next of adj[node] ?? []) stack.push(next);
                }
                const a = [...side].sort((p, q) => p - q);
                const b = Array.from({ length: n }, (_, i) => i).filter((i) => !side.has(i));
                if (a.length < 2 || b.length < 2) continue;
                splits.push(a.join(",") <= b.join(",") ? a.join(",") : b.join(","));
            }
        }
        const key = [...new Set(splits)].sort().join("|");
        if (!unique.has(key)) unique.set(key, adj);
    }
    return [...unique.values()];
}

function fitch(adj: Adj, states: number[][], k: number): number {
    const parent = new Map<number, number | null>([[0, null]]);
    const order = [0];
    for (let head = 0; head < order.length; head += 1) {
        const u = order[head] as number;
        for (const v of adj[u] ?? []) {
            if (!parent.has(v)) {
                parent.set(v, u);
                order.push(v);
            }
        }
    }
    let total = 0;
    for (let c = 0; c < k; c += 1) {
        const sets = new Map<number, Set<number>>();
        for (const u of [...order].reverse()) {
            const kids = (adj[u] ?? []).filter((v) => parent.get(v) === u);
            if (kids.length === 0) {
                sets.set(u, new Set([states[u]?.[c] ?? 0]));
                continue;
            }
            let current: Set<number> | null = null;
            for (const kid of kids) {
                const child = sets.get(kid) ?? new Set<number>();
                if (current === null) {
                    current = new Set(child);
                    continue;
                }
                const inter: Set<number> = new Set([...current].filter((s) => child.has(s)));
                if (inter.size > 0) {
                    current = inter;
                } else {
                    current = new Set([...current, ...child]);
                    total += 1;
                }
            }
            sets.set(u, current ?? new Set());
        }
    }
    return total;
}

function hasClade(adj: Adj, n: number, clade: Set<number>): boolean {
    const V = adj.length;
    for (let u = 0; u < V; u += 1) {
        for (const v of adj[u] ?? []) {
            if (u >= v) continue;
            const side = new Set<number>();
            const stack = [u];
            const seen = new Set<number>([v]);
            while (stack.length > 0) {
                const node = stack.pop() as number;
                if (seen.has(node)) continue;
                seen.add(node);
                if (node < n) side.add(node);
                for (const next of adj[node] ?? []) stack.push(next);
            }
            const other = new Set(Array.from({ length: n }, (_, i) => i).filter((i) => !side.has(i)));
            const equal = (a: Set<number>, b: Set<number>) =>
                a.size === b.size && [...a].every((x) => b.has(x));
            if (equal(side, clade) || equal(other, clade)) return true;
        }
    }
    return false;
}

function expected(input: Input): { best: number; bestWithout: number; support: number; trees: number } {
    const n = input.taxa.length;
    const index = new Map(input.taxa.map((t, i) => [t, i]));
    const states = input.taxa.map((t) => input.states[t] ?? []);
    const k = Math.max(...states.map((s) => s.length));
    const clade = new Set(input.clade.map((t) => index.get(t) as number));
    const trees = enumerateBinary(n);
    let best = Infinity;
    let bestWithout = Infinity;
    for (const tree of trees) {
        const score = fitch(tree, states, k);
        best = Math.min(best, score);
        if (!hasClade(tree, n, clade)) bestWithout = Math.min(bestWithout, score);
    }
    return { best, bestWithout, support: bestWithout - best, trees: trees.length };
}

describe("BremerSupport", () => {
    it("matches the independent Prufer enumeration oracle", () => {
        const input = mod.defaultInput as Input;
        const expectedResult = expected(input);
        const last = collect(input).at(-1);
        expect(expectedResult.trees).toBe(15);
        expect(last?.meta["best"]).toBe(expectedResult.best);
        expect(last?.meta["bestWithout"]).toBe(expectedResult.bestWithout);
        expect(last?.meta["support"]).toBe(expectedResult.support);
    });

    it("never reports negative support", () => {
        const last = collect(mod.defaultInput).at(-1);
        expect(Number(last?.meta["support"])).toBeGreaterThanOrEqual(0);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
