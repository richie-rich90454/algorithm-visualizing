/**
 * spanning-tree-congestion.test.ts - Independent oracle over all labeled trees
 * generated from Prufer sequences.
 */

import { describe, expect, it } from "vitest";
import mod from "./spanning-tree-congestion";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    demands: Array<[string, string, number]>;
}

/** Decode a Prufer sequence into the edge list of a labeled tree. */
function fromPrufer(sequence: number[], n: number): Array<[number, number]> {
    const degree = new Array<number>(n).fill(1);
    for (const value of sequence) {
        degree[value] = (degree[value] as number) + 1;
    }
    const edges: Array<[number, number]> = [];
    for (const value of sequence) {
        let leaf = 0;
        while ((degree[leaf] as number) !== 1) {
            leaf += 1;
        }
        edges.push([leaf, value]);
        degree[leaf] = (degree[leaf] as number) - 1;
        degree[value] = (degree[value] as number) - 1;
    }
    const rest: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (degree[i] === 1) {
            rest.push(i);
        }
    }
    if (rest.length === 2) {
        edges.push([rest[0] as number, rest[1] as number]);
    }
    return edges;
}

function congestion(task: Task, tree: Array<[number, number]>): number {
    const index = new Map<string, number>();
    task.vertices.forEach((v, i) => index.set(v, i));
    const adjacency = new Map<number, number[]>();
    for (const [a, b] of tree) {
        adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
        adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
    }
    const demands = task.demands.map(([s, t, amount]) => [
        index.get(s) as number,
        index.get(t) as number,
        amount,
    ]);
    let worst = 0;
    for (const [cutA, cutB] of tree) {
        const side = new Set<number>([cutA]);
        const queue = [cutA];
        while (queue.length > 0) {
            const current = queue.shift() as number;
            for (const next of adjacency.get(current) ?? []) {
                if ((current === cutA && next === cutB) || (current === cutB && next === cutA)) {
                    continue;
                }
                if (!side.has(next)) {
                    side.add(next);
                    queue.push(next);
                }
            }
        }
        let total = 0;
        for (const [s, t, amount] of demands) {
            if (side.has(s) !== side.has(t)) {
                total += amount;
            }
        }
        worst = Math.max(worst, total);
    }
    return worst;
}

function oracle(task: Task): number {
    const n = task.vertices.length;
    const index = new Map<string, number>();
    task.vertices.forEach((v, i) => index.set(v, i));
    const available = new Set(
        task.edges.map(([u, v]) => {
            const a = index.get(u) as number;
            const b = index.get(v) as number;
            return `${Math.min(a, b)}-${Math.max(a, b)}`;
        }),
    );
    let best = Infinity;
    const total = Math.pow(n, Math.max(0, n - 2));
    for (let code = 0; code < total; code += 1) {
        const sequence: number[] = [];
        let rest = code;
        for (let i = 0; i < n - 2; i += 1) {
            sequence.push(rest % n);
            rest = Math.floor(rest / n);
        }
        const tree = fromPrufer(sequence, n);
        const present = tree.every(([a, b]) =>
            available.has(`${Math.min(a, b)}-${Math.max(a, b)}`),
        );
        if (present) {
            best = Math.min(best, congestion(task, tree));
        }
    }
    return best;
}

describe("Minimum Spanning Tree Congestion", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(10);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches the Prufer-tree oracle on the default graph", () => {
        const expected = oracle(mod.defaultInput as Task);
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]?.meta.best).toBe(expected);
    });

    it("matches the oracle on a second graph", () => {
        const task: Task = {
            vertices: ["P", "Q", "R", "S"],
            edges: [
                ["P", "Q", 1],
                ["Q", "R", 1],
                ["R", "S", 1],
                ["S", "P", 1],
                ["P", "R", 5],
            ],
            demands: [
                ["P", "R", 4],
                ["Q", "S", 4],
            ],
        };
        const frames = [...mod.run(task)];
        expect(frames[frames.length - 1]?.meta.best).toBe(oracle(task));
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
