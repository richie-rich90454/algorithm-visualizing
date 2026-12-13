/**
 * xor-mst.test.ts - Compares the trie divide and conquer against Kruskal on
 * the complete XOR graph.
 */

import { describe, expect, it } from "vitest";
import mod from "./xor-mst";

function oracle(values: number[]): number {
    const parent = values.map((_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const edges: Array<[number, number, number]> = [];
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i + 1; j < values.length; j += 1) {
            edges.push([(values[i] as number) ^ (values[j] as number), i, j]);
        }
    }
    edges.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    let total = 0;
    let used = 0;
    for (const [weight, i, j] of edges) {
        const ri = find(i);
        const rj = find(j);
        if (ri !== rj) {
            parent[ri] = rj;
            total += weight;
            used += 1;
            if (used === values.length - 1) {
                break;
            }
        }
    }
    return total;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

describe("XOR Minimum Spanning Tree", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(3);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("matches Kruskal on the default values", () => {
        const values = (mod.defaultInput as { values: number[] }).values;
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]?.meta.mst).toBe(oracle(values));
    });

    it("matches Kruskal on random value sets", () => {
        const random = seeded(987654321);
        for (let trial = 0; trial < 40; trial += 1) {
            const values = Array.from({ length: 2 + Math.floor(random() * 8) }, () =>
                Math.floor(random() * 64),
            );
            const frames = [...mod.run({ values })];
            expect(frames[frames.length - 1]?.meta.mst, `trial ${trial}: ${values.join(",")}`).toBe(
                oracle(values),
            );
        }
    });

    it("handles a single value and duplicate values", () => {
        expect([...mod.run({ values: [7] })].pop()?.meta.mst).toBe(0);
        expect([...mod.run({ values: [4, 4, 4, 4] })].pop()?.meta.mst).toBe(0);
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
