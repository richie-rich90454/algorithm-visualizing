/**
 * modified-policy-iteration.test.ts - Exact policy iteration oracle, Bellman
 * optimality check, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./modified-policy-iteration";

const STATES = 5;
const GAMMA = 0.9;
const REWARD = [-1, 0, 0, 0, 1];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function transitions(state: number, action: number): Array<[number, number]> {
    if (state === 0 || state === STATES - 1) return [[state, 1]];
    const intended = state + (action === 1 ? 1 : -1);
    if (intended < 0 || intended > STATES - 1) return [[state, 1]];
    return [
        [intended, 0.8],
        [state, 0.2],
    ];
}

function expected(state: number, action: number, values: number[]): number {
    return transitions(state, action).reduce(
        (sum, [next, p]) => sum + p * ((REWARD[next] ?? 0) + GAMMA * (values[next] ?? 0)),
        0,
    );
}

/** Solve the 3 by 3 policy-evaluation linear system by Gaussian elimination. */
function exactEvaluation(policy: number[]): number[] {
    const inner = [1, 2, 3];
    const size = inner.length;
    const matrix: number[][] = [];
    const rhs: number[] = [];
    for (let row = 0; row < size; row += 1) {
        const s = inner[row] as number;
        const line = new Array<number>(size).fill(0);
        line[row] = 1;
        let reward = 0;
        for (const [next, p] of transitions(s, policy[s] ?? 0)) {
            reward += p * (REWARD[next] ?? 0);
            const col = inner.indexOf(next);
            if (col >= 0) line[col] -= GAMMA * p;
            else reward += GAMMA * p * (REWARD[next] ?? 0);
        }
        matrix.push(line);
        rhs.push(reward);
    }
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(matrix[row]?.[col] ?? 0) > Math.abs(matrix[pivot]?.[col] ?? 0)) pivot = row;
        }
        [matrix[col], matrix[pivot]] = [matrix[pivot] as number[], matrix[col] as number[]];
        [rhs[col], rhs[pivot]] = [rhs[pivot] as number, rhs[col] as number];
        for (let row = col + 1; row < size; row += 1) {
            const factor = (matrix[row]?.[col] ?? 0) / (matrix[col]?.[col] ?? 1);
            for (let c = col; c < size; c += 1) matrix[row]![c] = (matrix[row]![c] as number) - factor * (matrix[col]![c] as number);
            rhs[row] = (rhs[row] as number) - factor * (rhs[col] as number);
        }
    }
    const solution = new Array<number>(size).fill(0);
    for (let row = size - 1; row >= 0; row -= 1) {
        let value = rhs[row] as number;
        for (let c = row + 1; c < size; c += 1) value -= (matrix[row]?.[c] ?? 0) * (solution[c] ?? 0);
        solution[row] = value / (matrix[row]?.[row] ?? 1);
    }
    const values = new Array<number>(STATES).fill(0);
    values[0] = REWARD[0] as number;
    values[STATES - 1] = REWARD[STATES - 1] as number;
    inner.forEach((s, i) => {
        values[s] = solution[i] ?? 0;
    });
    return values;
}

function exactPolicyIteration(): { values: number[]; policy: number[] } {
    const policy = new Array<number>(STATES).fill(1);
    for (let round = 0; round < 50; round += 1) {
        const values = exactEvaluation(policy);
        let changed = false;
        for (let s = 1; s < STATES - 1; s += 1) {
            const left = expected(s, 0, values);
            const right = expected(s, 1, values);
            const best = right > left ? 1 : 0;
            if (best !== (policy[s] ?? 0)) {
                policy[s] = best;
                changed = true;
            }
        }
        if (!changed) return { values, policy };
    }
    return { values: exactEvaluation(policy), policy };
}

describe("Modified Policy Iteration", () => {
    it("converges to the exact policy-iteration fixed point", () => {
        const oracle = exactPolicyIteration();
        const last = collect().at(-1);
        const values = last?.meta["answer"] as number[];
        const policy = last?.meta["policy"] as number[];
        values.forEach((value, s) => expect(value).toBeCloseTo(oracle.values[s] ?? 0, 6));
        expect(policy).toEqual(oracle.policy);
    });

    it("leaves a policy that is greedy for every state", () => {
        const last = collect().at(-1);
        const values = last?.meta["answer"] as number[];
        const policy = last?.meta["policy"] as number[];
        for (let s = 1; s < STATES - 1; s += 1) {
            const chosen = expected(s, policy[s] ?? 0, values);
            for (const action of [0, 1]) {
                expect(chosen).toBeGreaterThanOrEqual(expected(s, action, values) - 1e-6);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
