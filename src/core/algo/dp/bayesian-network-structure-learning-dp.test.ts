/**
 * bayesian-network-structure-learning-dp.test.ts - Independent order-enumeration
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bayesian-network-structure-learning-dp";

interface Task {
    variables: string[];
    samples: number[][];
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function cardinality(task: Task, v: number): number {
    let max = 0;
    for (const row of task.samples) max = Math.max(max, row[v] ?? 0);
    return max + 1;
}

/** BIC score of one family, recomputed with a grouped count map. */
function familyScore(task: Task, v: number, parents: number[]): number {
    const groups = new Map<string, Map<number, number>>();
    for (const row of task.samples) {
        const key = parents.map((p) => row[p] ?? 0).join(":");
        const bucket = groups.get(key) ?? new Map<number, number>();
        bucket.set(row[v] ?? 0, (bucket.get(row[v] ?? 0) ?? 0) + 1);
        groups.set(key, bucket);
    }
    let logLikelihood = 0;
    for (const bucket of groups.values()) {
        const total = [...bucket.values()].reduce((sum, count) => sum + count, 0);
        for (const count of bucket.values()) {
            if (count > 0) logLikelihood += count * Math.log(count / total);
        }
    }
    const configurations = parents.reduce((product, p) => product * cardinality(task, p), 1);
    const free = (cardinality(task, v) - 1) * configurations;
    return logLikelihood - 0.5 * Math.log(task.samples.length) * free;
}

/** Enumerate every topological order and the best parents available in it. */
function oracle(task: Task): number {
    const n = task.variables.length;
    let best = Number.NEGATIVE_INFINITY;
    const walk = (order: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            let total = 0;
            const earlier: number[] = [];
            for (const v of order) {
                let local = Number.NEGATIVE_INFINITY;
                for (let mask = 0; mask < 1 << earlier.length; mask += 1) {
                    const parents = earlier.filter((_p, index) => (mask & (1 << index)) !== 0);
                    local = Math.max(local, familyScore(task, v, parents));
                }
                total += local;
                earlier.push(v);
            }
            best = Math.max(best, total);
            return;
        }
        for (let k = 0; k < remaining.length; k += 1) {
            const v = remaining[k]!;
            walk([...order, v], remaining.filter((_x, index) => index !== k));
        }
    };
    walk([], Array.from({ length: n }, (_v, index) => index));
    return best;
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(1);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        const line = frame.codeLineNumber ?? -1;
        expect(line).toBeGreaterThanOrEqual(0);
        expect(line).toBeLessThan(pc.length);
        used.add(line);
    });
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const CASES: Task[] = [
    mod.defaultInput as Task,
    {
        variables: ["A", "B", "C"],
        samples: [
            [0, 0, 0],
            [0, 0, 1],
            [0, 1, 1],
            [1, 1, 0],
            [1, 1, 1],
            [1, 0, 0],
            [1, 0, 1],
            [0, 1, 0],
        ],
    },
    {
        variables: ["X", "Y"],
        samples: [
            [0, 0],
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
            [1, 1],
        ],
    },
];

describe("BayesianNetworkStructureLearningDP", () => {
    it("matches the exhaustive order oracle", () => {
        for (const task of CASES) {
            const fs = frames(task);
            shape(fs);
            const last = fs[fs.length - 1]!;
            expect(last.meta["score"]).toBeCloseTo(oracle(task), 6);
        }
    });

    it("reports a topological structure whose score equals the optimum", () => {
        const task = CASES[0]!;
        const fs = frames(task);
        const last = fs[fs.length - 1]!;
        const parents = last.meta["parents"] as number[][];
        const order = last.meta["order"] as number[];
        const position = new Map(order.map((v, index) => [v, index]));
        let total = 0;
        parents.forEach((list, v) => {
            for (const p of list) expect(position.get(p)!).toBeLessThan(position.get(v)!);
            total += familyScore(task, v, list);
        });
        expect(total).toBeCloseTo(last.meta["score"] as number, 6);
    });

    it("is deterministic and terminates", () => {
        expect(frames()).toEqual(frames());
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
