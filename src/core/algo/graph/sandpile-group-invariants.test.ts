/**
 * sandpile-group-invariants.test.ts - Determinantal-divisor oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sandpile-group-invariants";

type Adj = Record<string, string[]>;

const GRAPHS: Adj[] = [
    (mod.defaultInput as { graph: Adj }).graph,
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Determinant of a small square matrix by cofactor expansion. */
function determinant(matrix: number[][]): number {
    if (matrix.length === 0) return 1;
    if (matrix.length === 1) return matrix[0][0];
    let total = 0;
    for (let col = 0; col < matrix.length; col += 1) {
        const minor = matrix.slice(1).map((row) => row.filter((_v, j) => j !== col));
        total += (col % 2 === 0 ? 1 : -1) * matrix[0][col] * determinant(minor);
    }
    return total;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        [x, y] = [y, x % y];
    }
    return x;
}

function reducedLaplacian(adjacency: Adj): number[][] {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(labels.map((label, i) => [label, i] as const));
    const full = labels.map(() => new Array<number>(labels.length).fill(0));
    for (const [source, neighbors] of Object.entries(adjacency)) {
        const i = index.get(source);
        if (i === undefined) continue;
        for (const raw of neighbors) {
            const j = index.get(String(raw));
            if (j === undefined || i === j) continue;
            full[i][j] = -1;
            full[i][i] += 1;
        }
    }
    return full.slice(0, -1).map((row) => row.slice(0, -1));
}

/** gcd of all k × k minors, the k-th determinantal divisor. */
function determinantalDivisor(matrix: number[][], k: number): number {
    const n = matrix.length;
    let result = 0;
    const rowChoices: number[][] = [];
    const chooseRows = (start: number, picked: number[]): void => {
        if (picked.length === k) {
            rowChoices.push([...picked]);
            return;
        }
        for (let i = start; i < n; i += 1) chooseRows(i + 1, [...picked, i]);
    };
    chooseRows(0, []);
    const colChoices = rowChoices;
    for (const rows of rowChoices) {
        for (const cols of colChoices) {
            const minor = rows.map((r) => cols.map((c) => matrix[r][c]));
            result = gcd(result, determinant(minor));
        }
    }
    return result;
}

describe("Sandpile Group Invariants", () => {
    it("matches the gcd of k × k minors for every determinantal divisor", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ graph: adjacency })];
            checkFrames(frames);
            const factors = frames[frames.length - 1]?.meta["factors"] as number[];
            expect(Array.isArray(factors)).toBe(true);
            const reduced = reducedLaplacian(adjacency);
            let product = 1;
            for (let k = 1; k <= factors.length; k += 1) {
                product *= factors[k - 1];
                expect(product).toBe(determinantalDivisor(reduced, k));
            }
            for (let k = 1; k < factors.length; k += 1) {
                expect(factors[k] % factors[k - 1]).toBe(0);
            }
            expect(frames[frames.length - 1]?.meta["spanningTrees"]).toBe(determinant(reduced));
            expect(frames[frames.length - 1]?.meta["groupOrder"]).toBe(product);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1)
            expect(used.has(line)).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
