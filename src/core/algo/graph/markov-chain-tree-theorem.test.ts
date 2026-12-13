import { describe, expect, it } from "vitest";
import mod from "./markov-chain-tree-theorem";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    pi?: number[];
    tau?: number[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function transitionFromEdges(edges: Array<[string, string, number]>): { labels: string[]; p: number[][] } {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const p = labels.map(() => labels.map(() => 0));
    for (const [a, b, w] of edges) {
        p[index.get(a)!]![index.get(b)!] += w;
    }
    for (let i = 0; i < labels.length; i += 1) {
        const total = p[i]!.reduce((s, v) => s + v, 0);
        p[i] = p[i]!.map((v) => (total > 0 ? v / total : 0));
    }
    return { labels, p };
}

function solveStationary(p: number[][]): number[] {
    const n = p.length;
    const a = Array.from({ length: n }, (_, i) => {
        const row = new Array<number>(n + 1).fill(0);
        for (let j = 0; j < n; j += 1) row[j] = p[j]![i]! - (i === j ? 1 : 0);
        return row;
    });
    a[0] = [...new Array<number>(n).fill(1), 1];
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        const tmp = a[pivot]!;
        a[pivot] = a[col]!;
        a[col] = tmp;
        const diagonal = a[col]![col]!;
        for (let j = col; j <= n; j += 1) a[col]![j] = a[col]![j]! / diagonal;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = a[row]![col]!;
            for (let j = col; j <= n; j += 1) a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
        }
    }
    return a.map((row) => row[n]!);
}

function cofactorDeterminant(matrix: number[][]): number {
    if (matrix.length === 1) return matrix[0]![0]!;
    let total = 0;
    for (let col = 0; col < matrix.length; col += 1) {
        const minor = matrix
            .slice(1)
            .map((row) => row.filter((_, j) => j !== col));
        total += (col % 2 === 0 ? 1 : -1) * matrix[0]![col]! * cofactorDeterminant(minor);
    }
    return total;
}

describe("Markov Chain Tree Theorem", () => {
    it("matches the stationary distribution solved from pi P = pi", () => {
        const input = mod.defaultInput as { edges: Array<[string, string, number]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const { p } = transitionFromEdges(input.edges);
        const expected = solveStationary(p);
        expect(meta.pi).toBeDefined();
        meta.pi!.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 8));
    });

    it("agrees with a cofactor expansion of each principal minor", () => {
        const input = mod.defaultInput as { edges: Array<[string, string, number]> };
        const { p } = transitionFromEdges(input.edges);
        const n = p.length;
        const laplacian = p.map((row, i) => row.map((value, j) => (i === j ? 1 - value : -value)));
        const expectedTau: number[] = [];
        for (let root = 0; root < n; root += 1) {
            const minor: number[][] = [];
            for (let i = 0; i < n; i += 1) {
                if (i === root) continue;
                const row: number[] = [];
                for (let j = 0; j < n; j += 1) {
                    if (j === root) continue;
                    row.push(laplacian[i]![j]!);
                }
                minor.push(row);
            }
            expectedTau.push(cofactorDeterminant(minor));
        }
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.tau).toBeDefined();
        meta.tau!.forEach((value, i) => expect(value).toBeCloseTo(expectedTau[i]!, 8));
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
