/**
 * maximum-points-with-cost.test.ts - Maximum Points with Cost.
 *
 * The oracle enumerates every choice of one column per row and applies the
 * travel penalty directly, which is independent of the module's DP.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-points-with-cost";

function oracle(points: number[][]): number {
    const rows = points.length;
    const cols = points[0]?.length ?? 0;
    let best = Number.NEGATIVE_INFINITY;
    const recurse = (row: number, previous: number, score: number): void => {
        if (row === rows) {
            best = Math.max(best, score);
            return;
        }
        for (let col = 0; col < cols; col += 1) {
            const penalty = row === 0 ? 0 : Math.abs(col - previous);
            recurse(row + 1, col, score + (points[row]?.[col] ?? 0) - penalty);
        }
    };
    recurse(0, 0, 0);
    return best;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("MaximumPointsWithCost", () => {
    it("matches the exhaustive oracle", () => {
        for (const input of [
            mod.defaultInput,
            { points: [[1, 5], [3, 2]] },
            { points: [[4, 2, 1], [1, 2, 3], [2, 2, 2]] },
        ]) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            const task = input as { points: number[][] };
            expect(last?.meta.answer).toBe(oracle(task.points));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? lines.length).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(second).toEqual(first);
    });
});
