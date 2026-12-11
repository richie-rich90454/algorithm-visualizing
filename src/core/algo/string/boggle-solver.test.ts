/** Brute-force path enumeration, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./boggle-solver";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function bruteForce(board: string[][], words: string[]): string[] {
    const dictionary = new Set(words);
    const maxLength = Math.max(0, ...words.map((word) => word.length));
    const rows = board.length;
    const cols = board[0]?.length ?? 0;
    const found = new Set<string>();
    const visit = (row: number, col: number, prefix: string, used: Set<string>): void => {
        if (prefix.length > maxLength) return;
        if (dictionary.has(prefix)) found.add(prefix);
        for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
                if (dr === 0 && dc === 0) continue;
                const nextRow = row + dr;
                const nextCol = col + dc;
                const key = `${nextRow}-${nextCol}`;
                if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols || used.has(key)) continue;
                used.add(key);
                visit(nextRow, nextCol, prefix + (board[nextRow]?.[nextCol] ?? ""), used);
                used.delete(key);
            }
        }
    };
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const key = `${row}-${col}`;
            visit(row, col, board[row]?.[col] ?? "", new Set([key]));
        }
    }
    return [...found].sort();
}

const BOARD = [
    ["c", "a", "t"],
    ["o", "d", "o"],
    ["g", "s", "e"],
];
const WORDS = ["cat", "cot", "dog", "dot", "dots", "code", "cog", "sat", "set", "tad", "tog", "zebra"];

describe("Boggle Solver", () => {
    it("matches brute-force path enumeration", () => {
        const frames = [...mod.run({ board: BOARD, words: WORDS })];
        checkFrames(frames, true);
        const meta = frames[frames.length - 1]?.meta["words"] as string[];
        expect(meta).toEqual(bruteForce(BOARD, WORDS));
    });

    it("handles a board where nothing matches", () => {
        const frames = [...mod.run({ board: [["x"]], words: ["cat"] })];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["foundCount"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
