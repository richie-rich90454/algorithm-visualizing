/** precedence-scheduling-subset-dp.test.ts - Correctness against permutation enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./precedence-scheduling-subset-dp";

interface Input {
    durations: number[];
    weights: number[];
    precedence: number[][];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

function cost(input: Input, order: number[]): number {
    let time = 0;
    let total = 0;
    for (const j of order) {
        time += input.durations[j] ?? 0;
        total += (input.weights[j] ?? 0) * time;
    }
    return total;
}

/** Independent oracle: try every permutation and keep the feasible ones. */
function brute(input: Input): { best: number; order: number[] } {
    const n = input.durations.length;
    let best = Number.POSITIVE_INFINITY;
    let bestOrder: number[] = [];
    const visit = (prefix: number[], used: boolean[]): void => {
        if (prefix.length === n) {
            const value = cost(input, prefix);
            if (value < best) {
                best = value;
                bestOrder = [...prefix];
            }
            return;
        }
        for (let j = 0; j < n; j += 1) {
            if (used[j]) continue;
            if (!(input.precedence[j] ?? []).every((p) => used[p])) continue;
            used[j] = true;
            prefix.push(j);
            visit(prefix, used);
            prefix.pop();
            used[j] = false;
        }
    };
    visit([], new Array<boolean>(n).fill(false));
    return { best, order: bestOrder };
}

describe("Precedence Scheduling Subset DP", () => {
    const input = mod.defaultInput as Input;

    it("matches the best feasible permutation", () => {
        const fs = frames(input);
        shapes(fs);
        const oracle = brute(input);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(oracle.best, 9);
    });

    it("returns a feasible order whose cost equals the reported answer", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const order = final?.meta["order"] as number[];
        expect(order.length).toBe(input.durations.length);
        const seen: boolean[] = new Array<boolean>(input.durations.length).fill(false);
        for (const j of order) {
            expect((input.precedence[j] ?? []).every((p) => seen[p])).toBe(true);
            seen[j] = true;
        }
        expect(cost(input, order)).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("handles a chain with no freedom", () => {
        const chain: Input = {
            durations: [2, 3, 1],
            weights: [1, 1, 1],
            precedence: [[], [0], [1]],
        };
        const fs = frames(chain);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(chain).best, 9);
    });

    it("handles jobs with no precedence", () => {
        const free: Input = { durations: [4, 1, 3], weights: [2, 5, 1], precedence: [[], [], []] };
        const fs = frames(free);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(free).best, 9);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
