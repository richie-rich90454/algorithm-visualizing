/** unequal-letter-cost-code-dp.test.ts - Exhaustive full-tree oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./unequal-letter-cost-code-dp";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

/** Every multiset of leaf costs of a full tree with n leaves and edge costs 1 and 2. */
function leafCostLists(n: number): number[][] {
    if (n === 1) return [[0]];
    const out: number[][] = [];
    for (let left = 1; left < n; left += 1) {
        const right = n - left;
        for (const l of leafCostLists(left)) {
            for (const r of leafCostLists(right)) {
                out.push([...l.map((c) => c + 1), ...r.map((c) => c + 2)].sort((a, b) => a - b));
                out.push([...l.map((c) => c + 2), ...r.map((c) => c + 1)].sort((a, b) => a - b));
            }
        }
    }
    return out;
}

function brute(weights: number[]): number {
    const w = [...weights].sort((a, b) => b - a);
    let best = Number.POSITIVE_INFINITY;
    for (const costs of leafCostLists(w.length)) {
        let total = 0;
        for (let i = 0; i < costs.length; i += 1) total += (costs[i] ?? 0) * (w[i] ?? 0);
        best = Math.min(best, total);
    }
    return best;
}

function shape(fs: VisualFrame[], n: number): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    const maxLevel = 2 * n + 2;
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBe((maxLevel + 1) * 4);
        expect(f.meta).toBeDefined();
    });
    const lines = new Set(fs.map((f) => f.codeLineNumber));
    for (let i = 0; i < pc.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Unequal Letter Cost Prefix Code", () => {
    it("matches exhaustive tree enumeration", () => {
        for (const weights of [[8, 5, 3], [1, 1, 1, 1], [5, 4, 3, 2, 1], [10, 1], [7]]) {
            const fs = frames({ weights });
            shape(fs, weights.length);
            expect(fs[fs.length - 1]!.meta["bestCost"]).toBe(brute(weights));
        }
    });

    it("assigns the cheapest codeword to the heaviest symbol", () => {
        const fs = frames({ weights: [1, 2, 3, 4, 5] });
        const sorted = [5, 4, 3, 2, 1];
        expect(fs[0]!.meta["weights"]).toEqual(sorted);
    });

    it("is deterministic and terminates", () => {
        const input = { weights: [9, 6, 4, 3, 2, 1] };
        const a = frames(input);
        const b = frames(input);
        expect(a[a.length - 1]!.meta["bestCost"]).toBe(b[b.length - 1]!.meta["bestCost"]);
        const g = mod.run(input);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
