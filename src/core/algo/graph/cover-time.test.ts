import { describe, expect, it } from "vitest";
import mod from "./cover-time";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    perStartValues?: number[];
    worstCoverTime?: number;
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

function solve(matrix: number[][], rhs: number[]): number[] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, rhs[i]!]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        const swap = a[pivot]!;
        a[pivot] = a[col]!;
        a[col] = swap;
        const diagonal = a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / diagonal;
            for (let j = col; j <= n; j += 1) a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let value = a[row]![n]!;
        for (let col = row + 1; col < n; col += 1) value -= a[row]![col]! * x[col]!;
        x[row] = value / a[row]![row]!;
    }
    return x;
}

/** Independent oracle: solve the whole absorbing chain at once. */
function expectedCoverTimes(edges: Array<[string, string]>): Map<string, number> {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const neighbors: number[][] = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) {
        const i = index.get(a)!;
        const j = index.get(b)!;
        neighbors[i]!.push(j);
        neighbors[j]!.push(i);
    }
    const full = (1 << n) - 1;
    const states: Array<[number, number]> = [];
    const key = (mask: number, v: number): string => `${mask}:${v}`;
    const lookup = new Map<string, number>();
    for (let mask = 1; mask <= full; mask += 1) {
        for (let v = 0; v < n; v += 1) {
            if (mask & (1 << v)) {
                lookup.set(key(mask, v), states.length);
                states.push([mask, v]);
            }
        }
    }
    const size = states.length;
    const matrix = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const rhs = new Array<number>(size).fill(1);
    states.forEach(([mask, v], row) => {
        matrix[row]![row] = 1;
        const degree = Math.max(1, neighbors[v]!.length);
        for (const w of neighbors[v]!) {
            const nextMask = mask | (1 << w);
            if (nextMask === full) continue;
            const col = lookup.get(key(nextMask, w))!;
            matrix[row]![col] = matrix[row]![col]! - 1 / degree;
        }
    });
    const solution = solve(matrix, rhs);
    const result = new Map<string, number>();
    for (let v = 0; v < n; v += 1) result.set(labels[v]!, solution[lookup.get(key(1 << v, v))!]!);
    return result;
}

describe("Expected Cover Time", () => {
    it("matches the solution of the full absorbing chain", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const expected = expectedCoverTimes(input.edges);
        const labels = [...expected.keys()].sort();
        expect(meta.perStartValues).toHaveLength(labels.length);
        labels.forEach((label, i) => {
            expect(meta.perStartValues![i]).toBeCloseTo(expected.get(label)!, 5);
        });
        expect(meta.worstCoverTime).toBeCloseTo(Math.max(...expected.values()), 5);
    });

    it("gives the known value four on the path A-B-C", () => {
        const frames = [
            ...mod.run({
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                ],
                start: "A",
            }),
        ];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.perStartValues![0]).toBeCloseTo(4, 5);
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
