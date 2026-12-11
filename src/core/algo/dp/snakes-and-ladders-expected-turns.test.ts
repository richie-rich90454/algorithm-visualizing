/**
 * snakes-and-ladders-expected-turns.test.ts - Exact linear-system oracle,
 * board validity, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { buildBoard, type Board } from "./snakes-and-ladders-expected-turns";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Solve E = 1 + P E exactly for the transient squares by Gaussian elimination. */
function exact(board: Board): number[] {
    const n = board.goal;
    const A: number[][] = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
    for (let s = 0; s < n; s += 1) {
        A[s]![s] = 1;
        for (let die = 1; die <= 6; die += 1) {
            let land = Math.min(board.goal, s + die);
            if (land < board.goal) {
                const jump = board.jumps.get(land);
                if (jump !== undefined) land = jump;
            }
            if (land < n) A[s]![land] = (A[s]![land] ?? 0) - 1 / 6;
        }
        A[s]![n] = 1;
    }
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(A[row]![col] ?? 0) > Math.abs(A[pivot]![col] ?? 0)) pivot = row;
        }
        [A[col], A[pivot]] = [A[pivot]!, A[col]!];
        const lead = A[col]![col] ?? 1;
        for (let j = col; j <= n; j += 1) A[col]![j] = (A[col]![j] ?? 0) / lead;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = A[row]![col] ?? 0;
            if (factor === 0) continue;
            for (let j = col; j <= n; j += 1) {
                A[row]![j] = (A[row]![j] ?? 0) - factor * (A[col]![j] ?? 0);
            }
        }
    }
    return A.map((row) => row[n] ?? 0);
}

describe("SnakesAndLaddersExpectedTurns", () => {
    it("matches the exact linear-system solution", () => {
        for (const size of [5, 6]) {
            const board = buildBoard(size);
            const solution = exact(board);
            const frames = collect({ size });
            const last = frames[frames.length - 1];
            expect(last?.meta.expected).toBeCloseTo(solution[0] ?? 0, 6);
        }
    });

    it("builds a valid board with no jump chains", () => {
        for (const size of [3, 4, 5, 6, 7]) {
            const board = buildBoard(size);
            const sources = new Set(board.jumps.keys());
            board.jumps.forEach((to, from) => {
                expect(from).toBeGreaterThan(0);
                expect(from).toBeLessThan(board.goal);
                expect(to).toBeGreaterThan(0);
                expect(to).toBeLessThan(board.goal);
                expect(to).not.toBe(from);
                expect(sources.has(to)).toBe(false);
            });
            expect(new Set(board.jumps.values()).size).toBe(board.jumps.size);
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
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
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
