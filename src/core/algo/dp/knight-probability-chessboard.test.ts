/**
 * knight-probability-chessboard.test.ts - Path-enumeration oracle, frame
 * shape, line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./knight-probability-chessboard";

const MOVES: Array<[number, number]> = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
];

/** Enumerate every equally likely path and keep the fraction that stays on. */
function brute(n: number, k: number, row: number, col: number): number {
    if (k === 0) return 1;
    let survivors = 0;
    for (const [dr, dc] of MOVES) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
            survivors += brute(n, k - 1, nr, nc);
        }
    }
    return survivors / 8;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const used = new Set<number>();
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc.length);
        used.add(frame.codeLineNumber as number);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.every((entity) => Number.isFinite(entity.value as number))).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    expect(used.size).toBe(pc.length);
}

describe("Knight Probability in Chessboard", () => {
    it("matches exhaustive path enumeration", () => {
        const cases: Array<[number, number, number, number]> = [
            [3, 1, 0, 0],
            [3, 2, 0, 0],
            [4, 3, 1, 2],
            [5, 2, 2, 2],
            [6, 3, 0, 0],
        ];
        for (const [n, k, row, col] of cases) {
            const fs = frames({ n, k, startRow: row, startCol: col });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["answer"])).toBeCloseTo(brute(n, k, row, col), 12);
        }
    });

    it("leaves a corner with probability 2/8 after one move", () => {
        const fs = frames({ n: 3, k: 1, startRow: 0, startCol: 0 });
        expect(Number(fs[fs.length - 1]?.meta["answer"])).toBeCloseTo(0.25, 12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        shape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBeGreaterThan(2);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
