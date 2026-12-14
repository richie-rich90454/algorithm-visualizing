/**
 * gold-mine.test.ts - Depth-first path oracle, frame shape, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gold-mine";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every legal route with plain recursion. */
function oracle(grid: number[][]): number {
    const rows = grid.length;
    const cols = Math.max(...grid.map((r) => r.length));
    const dfs = (row: number, col: number): number => {
        if (col >= cols) return 0;
        let best = 0;
        for (const next of [row - 1, row, row + 1]) {
            if (next >= 0 && next < rows) best = Math.max(best, dfs(next, col + 1));
        }
        return (grid[row]?.[col] ?? 0) + best;
    };
    let answer = 0;
    for (let row = 0; row < rows; row += 1) answer = Math.max(answer, dfs(row, 0));
    return answer;
}

describe("Gold Mine", () => {
    it("matches exhaustive path search", () => {
        const cases: number[][][] = [
            [
                [1, 3, 1, 5],
                [2, 2, 4, 1],
                [5, 0, 2, 3],
            ],
            [[7]],
            [
                [0, 0],
                [0, 0],
            ],
            [
                [2, 9, 1],
                [8, 3, 6],
            ],
        ];
        for (const grid of cases) {
            const frames = collect({ grid });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(grid));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
