/**
 * pc-algorithm-causal-discovery.test.ts - Correlation and partial
 * correlation against direct formulas, skeleton recovery checked with
 * brute-force d-separation, collider orientation, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { correlationMatrix, partialCorrelation } from "./pc-algorithm-causal-discovery";
import type { VisualFrame } from "@/types";

/** Seeded linear congruential generator so the synthetic data is fixed. */
function makeRandom(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return (state + 1) / 2147483649;
    };
}

/** Standard normal draws via Box-Muller. */
function makeNormal(seed: number): () => number {
    const uniform = makeRandom(seed);
    return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

/** Linear Gaussian data from parent lists with unit structural coefficients. */
function sampleFromDag(parents: number[][], samples: number, seed: number): number[][] {
    const normal = makeNormal(seed);
    const rows: number[][] = [];
    for (let t = 0; t < samples; t += 1) {
        const value = new Array<number>(parents.length).fill(0);
        for (let v = 0; v < parents.length; v += 1) {
            let acc = 0.5 * normal();
            for (const p of parents[v]!) acc += 0.9 * value[p]!;
            value[v] = acc;
        }
        rows.push(value);
    }
    return rows;
}

/** Brute-force d-separation using the moralized ancestral graph. */
function dSeparated(parents: number[][], x: number, y: number, given: number[]): boolean {
    const d = parents.length;
    const relevant = new Set<number>([x, y, ...given]);
    const stack = [...relevant];
    while (stack.length > 0) {
        const v = stack.pop()!;
        for (const p of parents[v]!) {
            if (!relevant.has(p)) {
                relevant.add(p);
                stack.push(p);
            }
        }
    }
    const adjacency: Array<Set<number>> = Array.from({ length: d }, () => new Set<number>());
    for (let v = 0; v < d; v += 1) {
        if (!relevant.has(v)) continue;
        const ps = parents[v]!.filter((p) => relevant.has(p));
        for (const p of ps) {
            adjacency[v]!.add(p);
            adjacency[p]!.add(v);
        }
        for (const a of ps)
            for (const b of ps)
                if (a !== b) {
                    adjacency[a]!.add(b);
                    adjacency[b]!.add(a);
                }
    }
    const blocked = new Set(given);
    const seen = new Set<number>([x]);
    const queue = [x];
    while (queue.length > 0) {
        const v = queue.shift()!;
        if (v === y) return false;
        for (const next of adjacency[v]!) {
            if (!blocked.has(next) && !seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return true;
}

/** True skeleton: pairs separated by at least one conditioning set. */
function trueSkeleton(parents: number[][]): Set<string> {
    const d = parents.length;
    const skeleton = new Set<string>();
    for (let i = 0; i < d; i += 1) {
        for (let j = i + 1; j < d; j += 1) {
            const others = Array.from({ length: d }, (_, k) => k).filter((k) => k !== i && k !== j);
            let separated = false;
            for (let mask = 0; mask < 1 << others.length && !separated; mask += 1) {
                const given = others.filter((_o, bit) => (mask & (1 << bit)) !== 0);
                if (dSeparated(parents, i, j, given)) separated = true;
            }
            if (!separated) skeleton.add(`${i}-${j}`);
        }
    }
    return skeleton;
}

/** Invert a small square matrix by Gauss-Jordan elimination. */
function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_v, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1)
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const p = a[col]![col]!;
        a[col] = a[col]!.map((v) => v / p);
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]![col]!;
            a[row] = a[row]!.map((v, k) => v - factor * a[col]![k]!);
        }
    }
    return a.map((row) => row.slice(n));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("PC Algorithm for Causal Discovery", () => {
    it("computes correlations and partial correlations from direct formulas", () => {
        const data = [
            [1, 2, 5],
            [2, 1, 4],
            [3, 4, 9],
            [4, 3, 8],
            [5, 7, 13],
            [6, 5, 12],
        ];
        const corr = correlationMatrix(data);
        const means = [0, 1, 2].map(
            (c) => data.reduce((total, row) => total + row[c]!, 0) / data.length,
        );
        for (let i = 0; i < 3; i += 1) {
            for (let j = 0; j < 3; j += 1) {
                let num = 0;
                let di = 0;
                let dj = 0;
                for (const row of data) {
                    num += (row[i]! - means[i]!) * (row[j]! - means[j]!);
                    di += (row[i]! - means[i]!) ** 2;
                    dj += (row[j]! - means[j]!) ** 2;
                }
                expect(corr[i]![j]!).toBeCloseTo(num / Math.sqrt(di * dj), 8);
            }
        }
        for (const given of [[], [0], [1], [0, 2]]) {
            for (const [i, j] of [
                [1, 2],
                [0, 2],
            ]) {
                if (given.includes(i) || given.includes(j)) continue;
                const indices = [i!, j!, ...given];
                const sub = indices.map((a) => indices.map((b) => corr[a!]![b!]!));
                const precision = invert(sub);
                const expected =
                    -precision[0]![1]! / Math.sqrt(precision[0]![0]! * precision[1]![1]!);
                expect(partialCorrelation(corr, i!, j!, given)).toBeCloseTo(expected, 8);
            }
        }
    });

    it("recovers the skeleton of a synthetic DAG checked by brute-force d-separation", () => {
        const parents = [[], [], [0, 1], [2]];
        const data = sampleFromDag(parents, 300, 20240607);
        const frames = [...mod.run({ data, alpha: 0.05, maxCondSet: 2 })];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const edgeTable = final["edgeTable"] as number[][];
        const learned = new Set(edgeTable.map(([i, j]) => `${i}-${j}`));
        expect(learned).toEqual(trueSkeleton(parents));
    });

    it("orients the unshielded collider and leaves the chain undirected", () => {
        const parents = [[], [], [0, 1], [2]];
        const data = sampleFromDag(parents, 300, 20240607);
        const frames = [...mod.run({ data, alpha: 0.05, maxCondSet: 2 })];
        const final = frames.at(-1)!.meta;
        const edgeTable = final["edgeTable"] as number[][];
        const direction = (i: number, j: number): number =>
            edgeTable.find((row) => row[0] === i && row[1] === j)?.[2] ?? 0;
        expect(direction(0, 2)).toBe(1);
        expect(direction(1, 2)).toBe(1);
        expect(direction(2, 3)).toBe(1);
        const directed = edgeTable.filter((row) => row[2] !== 0);
        expect(directed.length).toBe(3);
    });

    it("orients the collider in the default example", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const edgeTable = final["edgeTable"] as number[][];
        expect(edgeTable).toContainEqual([0, 2, 1]);
        expect(edgeTable).toContainEqual([1, 2, 1]);
        expect(edgeTable.length).toBe(2);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
