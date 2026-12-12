/**
 * semi-markov-decision-process.test.ts - Policy-enumeration oracle with exact
 * linear policy evaluation, Bellman residual, frame shape, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./semi-markov-decision-process";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line), `line ${line} referenced`).toBe(true);
    }
}

/** Gaussian elimination with partial pivoting for a dense small system. */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const M: number[][] = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(M[row]![col]!) > Math.abs(M[pivot]![col]!)) pivot = row;
        }
        const swap = M[col]!;
        M[col] = M[pivot]!;
        M[pivot] = swap;
        const value = M[col]![col]!;
        for (let c = col; c <= n; c += 1) M[col]![c] = M[col]![c]! / value;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = M[row]![col]!;
            for (let c = col; c <= n; c += 1) M[row]![c] = M[row]![c]! - factor * M[col]![c]!;
        }
    }
    return M.map((row) => row[n] ?? 0);
}

/** Exact value of one stationary deterministic policy. */
function evaluatePolicy(
    policy: number[],
    rewards: number[][],
    durations: number[][],
    transitions: number[][][],
    gamma: number,
): number[] {
    const n = policy.length;
    const A: number[][] = Array.from({ length: n }, (_, s) => {
        const a = policy[s] ?? 0;
        return Array.from({ length: n }, (_, t) => {
            const base = t === s ? 1 : 0;
            return base - Math.pow(gamma, durations[s]?.[a] ?? 1) * (transitions[s]?.[a]?.[t] ?? 0);
        });
    });
    const b = policy.map((a, s) => rewards[s]?.[a] ?? 0);
    return solveLinear(A, b);
}

/** Max over all stationary deterministic policies, componentwise. */
function optimalByEnumeration(
    rewards: number[][],
    durations: number[][],
    transitions: number[][][],
    gamma: number,
): number[] {
    const n = rewards.length;
    const actions = Math.max(1, rewards[0]?.length ?? 1);
    const total = Math.pow(actions, n);
    let best = new Array<number>(n).fill(Number.NEGATIVE_INFINITY);
    for (let code = 0; code < total; code += 1) {
        const policy: number[] = [];
        let rest = code;
        for (let s = 0; s < n; s += 1) {
            policy.push(rest % actions);
            rest = Math.floor(rest / actions);
        }
        const value = evaluatePolicy(policy, rewards, durations, transitions, gamma);
        best = best.map((v, s) => Math.max(v, value[s] ?? Number.NEGATIVE_INFINITY));
    }
    return best;
}

const rewards = [
    [1, 0],
    [0, 2],
    [1, 1],
];
const durations = [
    [1, 3],
    [2, 1],
    [1, 2],
];
const transitions = [
    [
        [0.7, 0.3, 0],
        [0.2, 0, 0.8],
    ],
    [
        [0, 0.6, 0.4],
        [0.5, 0.5, 0],
    ],
    [
        [0.3, 0.7, 0],
        [0, 0, 1],
    ],
];
const gamma = 0.85;

describe("Semi-Markov Decision Process", () => {
    it("matches exact policy enumeration", () => {
        const fs = frames({ gamma, tolerance: 1e-12, maxIterations: 300, rewards, durations, transitions });
        shapes(fs);
        const values = fs[fs.length - 1]!.meta.values as number[];
        const expected = optimalByEnumeration(rewards, durations, transitions, gamma);
        values.forEach((v, s) => {
            expect(v).toBeCloseTo(expected[s] ?? 0, 6);
        });
    });

    it("satisfies the semi-Markov Bellman equation", () => {
        const fs = frames({ gamma, tolerance: 1e-12, maxIterations: 300, rewards, durations, transitions });
        const values = fs[fs.length - 1]!.meta.values as number[];
        values.forEach((v, s) => {
            let best = Number.NEGATIVE_INFINITY;
            for (let a = 0; a < (rewards[s]?.length ?? 0); a += 1) {
                let expected = 0;
                for (let t = 0; t < values.length; t += 1) {
                    expected += (transitions[s]?.[a]?.[t] ?? 0) * (values[t] ?? 0);
                }
                best = Math.max(best, (rewards[s]?.[a] ?? 0) + Math.pow(gamma, durations[s]?.[a] ?? 1) * expected);
            }
            expect(Math.abs(best - v)).toBeLessThan(1e-4);
        });
    });

    it("agrees with the closed form on a one-state process", () => {
        const singleRewards = [[2]];
        const singleDurations = [[2]];
        const singleTransitions = [[[1]]];
        const fs = frames({
            gamma: 0.9,
            tolerance: 1e-12,
            maxIterations: 300,
            rewards: singleRewards,
            durations: singleDurations,
            transitions: singleTransitions,
        });
        const value = (fs[fs.length - 1]!.meta.values as number[])[0] ?? 0;
        expect(value).toBeCloseTo(2 / (1 - Math.pow(0.9, 2)), 5);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
