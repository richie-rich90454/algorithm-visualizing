/**
 * quantile-normalization.test.ts - Independent sort-and-rank oracle, common
 * distribution invariant, rank preservation, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./quantile-normalization";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Oracle {
    ranks: number[][];
    reference: number[];
    normalized: number[][];
}

/** Independent implementation: stable per-column sort, rank-wise mean, lookup. */
function oracle(matrix: number[][]): Oracle {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const ranks: number[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const sorted: number[][] = [];
    for (let col = 0; col < cols; col += 1) {
        const order = Array.from({ length: rows }, (_, row) => row).sort(
            (a, b) => (matrix[a]?.[col] ?? 0) - (matrix[b]?.[col] ?? 0) || a - b,
        );
        order.forEach((row, rank) => {
            ranks[row]![col] = rank;
        });
        sorted.push(order.map((row) => matrix[row]?.[col] ?? 0));
    }
    const reference = Array.from({ length: rows }, (_, rank) =>
        sorted.reduce((sum, column) => sum + (column[rank] ?? 0), 0) / Math.max(1, cols),
    );
    const normalized = matrix.map((row, r) => row.map((_value, c) => reference[ranks[r]![c]!]!));
    return { ranks, reference, normalized };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Quantile normalization", () => {
    it("matches the independent rank and reference oracle", () => {
        const input = mod.defaultInput as { matrix: number[][] };
        const frames = collect();
        const last = frames.at(-1)!;
        const expected = oracle(input.matrix);
        expect(last.meta["ranks"]).toEqual(expected.ranks);
        const normalized = last.meta["normalized"] as number[][];
        expected.normalized.forEach((row, r) =>
            row.forEach((value, c) => expect(normalized[r]![c]).toBeCloseTo(value, 5)),
        );
        checkFrames(frames, input.matrix.length, input.matrix[0]!.length);
    });

    it("gives every column the same sorted distribution", () => {
        const normalized = collect().at(-1)!.meta["normalized"] as number[][];
        const cols = normalized[0]!.length;
        const first = normalized.map((row) => row[0]!).sort((a, b) => a - b);
        for (let col = 1; col < cols; col += 1) {
            const column = normalized.map((row) => row[col]!).sort((a, b) => a - b);
            column.forEach((value, r) => expect(value).toBeCloseTo(first[r]!, 6));
        }
    });

    it("preserves the rank of every cell inside its column", () => {
        const input = mod.defaultInput as { matrix: number[][] };
        const ranks = collect().at(-1)!.meta["ranks"] as number[][];
        const normalized = collect().at(-1)!.meta["normalized"] as number[][];
        const rows = input.matrix.length;
        const cols = input.matrix[0]!.length;
        for (let col = 0; col < cols; col += 1) {
            const order = Array.from({ length: rows }, (_, row) => row).sort(
                (a, b) => normalized[a]![col]! - normalized[b]![col]! || ranks[a]![col]! - ranks[b]![col]!,
            );
            order.forEach((row, rank) => expect(ranks[row]![col]).toBe(rank));
        }
    });

    it("keeps a matrix whose columns already match unchanged", () => {
        const matrix = [
            [1, 1],
            [2, 2],
            [3, 3],
        ];
        const normalized = collect({ matrix }).at(-1)!.meta["normalized"] as number[][];
        expect(normalized).toEqual(matrix);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
