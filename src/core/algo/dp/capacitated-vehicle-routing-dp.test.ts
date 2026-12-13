/** capacitated-vehicle-routing-dp.test.ts - Compares against route-partition brute force. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./capacitated-vehicle-routing-dp";

type Point = [number, number];

function distMatrix(points: Point[]): number[][] {
    return points.map((p) => points.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
}

/** Best depot-to-depot tour over one subset, by enumerating its orders. */
function routeCost(subset: number, dist: number[][], depotIndex = 0): number {
    const members: number[] = [];
    for (let i = 0; i < 32; i += 1) {
        if ((subset & (1 << i)) !== 0) members.push(i + 1);
    }
    let best = Infinity;
    const permute = (left: number[], order: number[]): void => {
        if (left.length === 0) {
            let cost = dist[depotIndex]?.[order[0] ?? depotIndex] ?? 0;
            for (let i = 0; i + 1 < order.length; i += 1) {
                cost += dist[order[i] ?? 0]?.[order[i + 1] ?? 0] ?? 0;
            }
            cost += dist[order[order.length - 1] ?? depotIndex]?.[depotIndex] ?? 0;
            best = Math.min(best, cost);
            return;
        }
        for (let i = 0; i < left.length; i += 1) {
            const next = left[i] ?? 0;
            permute(
                left.filter((_, j) => j !== i),
                [...order, next],
            );
        }
    };
    permute(members, []);
    return best;
}

/** Independent oracle: partition customers into feasible routes and sum tours. */
function brute(demands: number[], points: Point[], capacity: number): number {
    const n = demands.length;
    const dist = distMatrix(points);
    const full = (1 << n) - 1;
    const load = (subset: number): number => {
        let total = 0;
        for (let i = 0; i < n; i += 1) if ((subset & (1 << i)) !== 0) total += demands[i] ?? 0;
        return total;
    };
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let best = Infinity;
        for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
            if (load(sub) > capacity) continue;
            best = Math.min(best, routeCost(sub, dist) + solve(mask ^ sub));
        }
        memo.set(mask, best);
        return best;
    };
    return solve(full);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.meta).toBeDefined();
    });
}

describe("Capacitated Vehicle Routing DP", () => {
    it("matches brute-force route partitioning on the default instance", () => {
        const input = mod.defaultInput as {
            depot: Point;
            customers: Point[];
            demands: number[];
            capacity: number;
        };
        const fs = frames(input);
        shapes(fs);
        const expected = brute(input.demands, [input.depot, ...input.customers], input.capacity);
        expect(fs[fs.length - 1]?.meta["bestCost"]).toBeCloseTo(expected, 9);
    });

    it("reduces to a single tour when total demand fits capacity", () => {
        const input = {
            depot: [0, 0] as Point,
            customers: [
                [2, 0],
                [2, 2],
                [0, 2],
            ] as Point[],
            demands: [1, 1, 1],
            capacity: 5,
        };
        const fs = frames(input);
        shapes(fs);
        const expected = brute(input.demands, [input.depot, ...input.customers], input.capacity);
        expect(fs[fs.length - 1]?.meta["bestCost"]).toBeCloseTo(expected, 9);
    });

    it("covers every pseudocode line on the default input", () => {
        const seen = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber ?? 0));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) {
            // drain
        }
        expect(g.next().done).toBe(true);
    });
});
