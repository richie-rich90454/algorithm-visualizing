/**
 * tree-dating.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-dating";
import type { VisualFrame } from "@/types";

type Parents = Record<string, string | null>;

/** Solve the harmonic (Laplacian) system exactly by Gaussian elimination. */
function exactAges(
    parents: Parents,
    ids: string[],
    tipDates: Record<string, number>,
): Record<string, number> {
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parents[id];
        if (parent && ids.includes(parent)) {
            adjacency.get(id)?.push(parent);
            adjacency.get(parent)?.push(id);
            children.get(parent)?.push(id);
        }
    }
    const leaves = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const internal = ids.filter((id) => (children.get(id) ?? []).length > 0);
    const index = new Map(internal.map((id, i) => [id, i]));
    const k = internal.length;
    const matrix: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const rhs: number[] = new Array<number>(k).fill(0);
    for (const id of internal) {
        const row = index.get(id) as number;
        const neighbors = adjacency.get(id) ?? [];
        matrix[row][row] = neighbors.length;
        for (const neighbor of neighbors) {
            if (index.has(neighbor)) {
                matrix[row][index.get(neighbor) as number] -= 1;
            } else {
                rhs[row] += tipDates[neighbor] ?? 0;
            }
        }
    }
    // Gaussian elimination with partial pivoting.
    for (let col = 0; col < k; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < k; row += 1) {
            if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) {
                pivot = row;
            }
        }
        [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
        [rhs[col], rhs[pivot]] = [rhs[pivot], rhs[col]];
        const lead = matrix[col][col];
        for (let row = col + 1; row < k; row += 1) {
            const factor = matrix[row][col] / lead;
            for (let c = col; c < k; c += 1) {
                matrix[row][c] -= factor * matrix[col][c];
            }
            rhs[row] -= factor * rhs[col];
        }
    }
    const solution: number[] = new Array<number>(k).fill(0);
    for (let row = k - 1; row >= 0; row -= 1) {
        let total = rhs[row];
        for (let c = row + 1; c < k; c += 1) {
            total -= matrix[row][c] * solution[c];
        }
        solution[row] = total / matrix[row][row];
    }
    const result: Record<string, number> = {};
    for (const leaf of leaves) {
        result[leaf] = tipDates[leaf] ?? 0;
    }
    internal.forEach((id, i) => {
        result[id] = solution[i];
    });
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Least-Squares Tree Dating", () => {
    it("dates the default tree", () => {
        const input = mod.defaultInput as {
            parentMap: Parents;
            ids: string[];
            tipDates: Record<string, number>;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const ages = finalMeta?.["ages"] as number[];
        const expected = exactAges(input.parentMap, input.ids, input.tipDates);
        input.ids.forEach((id, i) => {
            expect(ages[i]).toBeCloseTo(expected[id] as number, 5);
        });
        expect(ages[0]).toBeCloseTo(1.5, 6);
        expect(ages[1]).toBeCloseTo(5 / 6, 6);
        expect(ages[2]).toBeCloseTo(13 / 6, 6);
        expect(finalMeta?.["residual"] as number).toBeLessThan(1e-8);
    });

    it("matches the exact harmonic solution on random trees", () => {
        let seed = 89;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        for (let t = 0; t < 30; t += 1) {
            const n = 2 + pick(8);
            const ids = Array.from({ length: n }, (_, i) => `v${i}`);
            const parents: Parents = { v0: null };
            for (let i = 1; i < n; i += 1) {
                parents[`v${i}`] = `v${pick(i)}`;
            }
            const children = new Set(Object.values(parents).filter(Boolean) as string[]);
            const tipDates: Record<string, number> = {};
            for (const id of ids) {
                if (!children.has(id)) {
                    tipDates[id] = pick(6);
                }
            }
            const frames = [...mod.run({ parentMap: parents, ids, tipDates })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            const ages = finalMeta?.["ages"] as number[];
            const expected = exactAges(parents, ids, tipDates);
            ids.forEach((id, i) => {
                expect(ages[i]).toBeCloseTo(expected[id] as number, 4);
            });
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
