/**
 * column-generation.test.ts - Independent full-master LP oracle, feasibility
 * of the reported solution, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./column-generation";
import type { VisualFrame } from "@/types";

interface Instance {
    stock: number;
    items: number[];
    demands: number[];
}

/** Independent pattern enumeration, written with explicit nested counters. */
function allPatterns(items: number[], stock: number): number[][] {
    const result: number[][] = [];
    const counts = items.map(() => 0);
    const visit = (index: number, left: number): void => {
        if (index === items.length) {
            if (counts.reduce((sum, count) => sum + count, 0) > 0) {
                result.push([...counts]);
            }
            return;
        }
        for (let count = 0; count * items[index]! <= left; count += 1) {
            counts[index] = count;
            visit(index + 1, left - count * items[index]!);
        }
        counts[index] = 0;
    };
    visit(0, stock);
    return result;
}

/** Independent dense solve by Gauss-Jordan elimination. */
function solve(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const rows = matrix.map((row, index) => [...row, rhs[index]!]);
    for (let col = 0; col < n; col += 1) {
        let pivot = -1;
        for (let row = col; row < n; row += 1) {
            if (Math.abs(rows[row]![col]!) > 1e-10) {
                pivot = row;
                break;
            }
        }
        if (pivot < 0) {
            return null;
        }
        [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
        const scale = rows[col]![col]!;
        for (let k = col; k <= n; k += 1) {
            rows[col]![k] = rows[col]![k]! / scale;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = rows[row]![col]!;
            for (let k = col; k <= n; k += 1) {
                rows[row]![k] = rows[row]![k]! - factor * rows[col]![k]!;
            }
        }
    }
    return rows.map((row) => row[n]!);
}

/** Independent optimum of the master containing every pattern. */
function fullMasterOptimum(instance: Instance): number {
    const patterns = allPatterns(instance.items, instance.stock);
    const m = instance.demands.length;
    let best = Infinity;
    const basis = new Array<number>(m).fill(0);
    const walk = (depth: number, start: number): void => {
        if (depth === m) {
            const matrix = Array.from({ length: m }, (_, row) =>
                basis.map((col) => patterns[col]![row] ?? 0),
            );
            const x = solve(matrix, instance.demands);
            if (!x || x.some((value) => value < -1e-9)) {
                return;
            }
            const objective = x.reduce((sum, value) => sum + Math.max(0, value), 0);
            if (objective < best) {
                best = objective;
            }
            return;
        }
        for (let index = start; index < patterns.length; index += 1) {
            basis[depth] = index;
            walk(depth + 1, index + 1);
        }
    };
    walk(0, 0);
    return best;
}

function checkFrames(frames: VisualFrame[], instance: Instance): void {
    const width = instance.items.length + 2;
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(Number(frame.meta["rows"]) * width);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ColumnGeneration", () => {
    it("matches an exhaustive full-master solve on several instances", () => {
        const instances: Instance[] = [
            mod.defaultInput as Instance,
            { stock: 10, items: [5, 3], demands: [4, 5] },
            { stock: 12, items: [7, 4, 2], demands: [1, 2, 3] },
            { stock: 9, items: [4, 3], demands: [2, 2] },
        ];
        for (const instance of instances) {
            const frames = [...mod.run(instance)];
            checkFrames(frames, instance);
            const final = frames[frames.length - 1]!;
            expect(final.meta["done"]).toBe(true);
            expect(Number(final.meta["objective"])).toBeCloseTo(fullMasterOptimum(instance), 6);
        }
    });

    it("reports demands satisfied by the final pattern counts", () => {
        const instance = mod.defaultInput as Instance;
        const frames = [...mod.run(instance)];
        const final = frames[frames.length - 1]!;
        const columns = (final.meta["columns"] as string[]).map((column) =>
            column.split(",").map(Number),
        );
        const values = final.meta["values"] as number[];
        expect(values.length).toBe(columns.length);
        for (let item = 0; item < instance.demands.length; item += 1) {
            const produced = columns.reduce(
                (sum, column, index) => sum + (column[item] ?? 0) * (values[index] ?? 0),
                0,
            );
            expect(produced).toBeGreaterThanOrEqual(instance.demands[item]! - 1e-6);
        }
        const objective = values.reduce((sum, value) => sum + value, 0);
        expect(objective).toBeCloseTo(Number(final.meta["objective"]), 9);
    });

    it("never increases the restricted-master objective", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previous = Infinity;
        for (const frame of frames) {
            if (frame.codeLineNumber === 1) {
                const objective = Number(frame.meta["objective"]);
                expect(objective).toBeLessThanOrEqual(previous + 1e-9);
                previous = objective;
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
