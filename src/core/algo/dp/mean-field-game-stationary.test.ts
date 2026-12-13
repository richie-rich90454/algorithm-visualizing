/**
 * mean-field-game-stationary.test.ts - Independent policy enumeration oracle,
 * Bellman and occupation consistency, frame shape, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mean-field-game-stationary";

interface Task {
    states: string[];
    actions: number[][];
    transitions: number[][][];
    reward: number[][];
    congestion: number[];
    discount: number;
    initial: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = r;
        }
        const tmp = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = tmp;
        const pv = a[col]?.[col] ?? 1;
        for (let c = col; c <= n; c += 1) a[col]![c] = (a[col]?.[c] ?? 0) / pv;
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = a[r]?.[col] ?? 0;
            for (let c = col; c <= n; c += 1) a[r]![c] = (a[r]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
        }
    }
    return a.map((row) => row[n] ?? 0);
}

const task = mod.defaultInput as Task;

function transitionRow(s: number, a: number): number[] {
    const n = task.states.length;
    const row = new Array<number>(n).fill(0);
    const next = task.transitions[s]?.[a] ?? [];
    if (next.length === 0) {
        row[s] = 1;
        return row;
    }
    for (const t of next) row[t] = (row[t] ?? 0) + 1 / next.length;
    return row;
}

function dot(row: number[], v: number[]): number {
    return row.reduce((sum, p, i) => sum + p * (v[i] ?? 0), 0);
}

function policyMoments(policy: number[]): { value: number[]; meanField: number[] } {
    const n = task.states.length;
    const gamma = task.discount;
    const p = task.states.map((_, s) => transitionRow(s, policy[s] ?? 0));

    const aFlow = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - gamma * (p[j]?.[i] ?? 0)),
    );
    const meanField = solveLinear(aFlow, task.initial.map((x) => (1 - gamma) * x));

    const aValue = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - gamma * (p[i]?.[j] ?? 0)),
    );
    const r = task.states.map((_, s) => (task.reward[s]?.[policy[s] ?? 0] ?? 0) - (task.congestion[s] ?? 0) * (meanField[s] ?? 0));
    const value = solveLinear(aValue, r);
    return { value, meanField };
}

function equilibria(): number[][] {
    const choices = task.actions.map((acts) => acts);
    const found: number[][] = [];
    const total = choices.reduce((count, acts) => count * acts.length, 1);
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        const policy: number[] = [];
        for (const acts of choices) {
            policy.push(acts[rest % acts.length] ?? 0);
            rest = Math.floor(rest / acts.length);
        }
        const { value, meanField } = policyMoments(policy);
        let greedy = true;
        for (let s = 0; s < task.states.length; s += 1) {
            for (const a of task.actions[s] ?? []) {
                const q =
                    (task.reward[s]?.[a] ?? 0) -
                    (task.congestion[s] ?? 0) * (meanField[s] ?? 0) +
                    task.discount * dot(transitionRow(s, a), value);
                if (q > (value[s] ?? 0) + 1e-7) greedy = false;
            }
        }
        if (greedy) found.push(policy);
    }
    return found;
}

describe("MeanFieldGameStationary", () => {
    it("converges to a policy that is an equilibrium by exhaustive enumeration", () => {
        const frames = collect(task);
        const last = frames[frames.length - 1]!;
        const policy = last.meta["policy"] as number[];
        const candidates = equilibria();
        expect(candidates.length).toBeGreaterThan(0);
        expect(candidates.some((p) => p.every((a, s) => a === policy[s]))).toBe(true);
    });

    it("reports values and mean field consistent with the final policy", () => {
        const frames = collect(task);
        const last = frames[frames.length - 1]!;
        const policy = last.meta["policy"] as number[];
        const { value, meanField } = policyMoments(policy);
        const reportedValue = last.meta["value"] as number[];
        const reportedMeanField = last.meta["meanField"] as number[];
        reportedValue.forEach((v, s) => expect(v).toBeCloseTo(value[s]!, 4));
        reportedMeanField.forEach((m, s) => expect(m).toBeCloseTo(meanField[s]!, 4));
        expect(last.meta["equilibrium"]).toBe(true);
    });

    it("emits well-formed graph frames with every code line used", () => {
        const frames = collect(task);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(task)).toEqual(collect(task));
    });
});
