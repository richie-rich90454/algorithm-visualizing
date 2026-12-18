/** connect-four.test.ts - Brute-force negamax oracle, board legality, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./connect-four";
import type { VisualFrame } from "@/types";

const DIRECTIONS: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
];

function other(player: string): string {
    return player === "R" ? "Y" : "R";
}

/** Plain negamax without pruning, used as the independent oracle. */
function referenceScores(
    rows: number,
    cols: number,
    moves: number[],
    depth: number,
): { scores: number[]; bestColumn: number; bestScore: number } {
    const columns: string[][] = Array.from({ length: cols }, () => []);
    let applied = 0;
    for (const move of moves) {
        if (move >= 0 && move < cols && (columns[move]?.length ?? 0) < rows) {
            columns[move]!.push(applied % 2 === 0 ? "R" : "Y");
            applied += 1;
        }
    }
    const player = applied % 2 === 0 ? "R" : "Y";

    const wins = (col: number, level: number, who: string): boolean => {
        for (const [dc, dr] of DIRECTIONS) {
            let count = 1;
            for (const sign of [-1, 1]) {
                let c = col + dc * sign;
                let r = level + dr * sign;
                while (c >= 0 && c < cols && r >= 0 && r < rows && columns[c]?.[r] === who) {
                    count += 1;
                    c += dc * sign;
                    r += dr * sign;
                }
            }
            if (count >= 4) return true;
        }
        return false;
    };

    function negamax(remaining: number, who: string): number {
        if (remaining === 0) return 0;
        let best = -1000;
        let any = false;
        for (let col = 0; col < cols; col += 1) {
            if ((columns[col]?.length ?? 0) >= rows) continue;
            any = true;
            const level = columns[col]!.length;
            columns[col]!.push(who);
            const score = wins(col, level, who) ? 1000 : -negamax(remaining - 1, other(who));
            columns[col]!.pop();
            best = Math.max(best, score);
        }
        return any ? best : 0;
    }

    const scores: number[] = [];
    for (let col = 0; col < cols; col += 1) {
        if ((columns[col]?.length ?? 0) >= rows) {
            scores.push(-9999);
            continue;
        }
        const level = columns[col]!.length;
        columns[col]!.push(player);
        scores.push(wins(col, level, player) ? 1000 : -negamax(depth - 1, other(player)));
        columns[col]!.pop();
    }
    let bestColumn = -1;
    let bestScore = -1000;
    scores.forEach((score, col) => {
        if (score === -9999) return;
        if (bestColumn === -1 || score > bestScore) {
            bestColumn = col;
            bestScore = score;
        }
    });
    return { scores, bestColumn, bestScore };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(rows * cols);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const heights = frame.meta["heights"] as number[];
        expect(heights.every((height) => height >= 0 && height <= rows)).toBe(true);
    });
}

describe("connect-four", () => {
    it("scores every column exactly like brute-force negamax", () => {
        const cases = [
            { rows: 4, cols: 4, moves: [0, 1], depth: 3 },
            { rows: 4, cols: 4, moves: [0, 1, 2], depth: 3 },
            { rows: 5, cols: 5, moves: [2, 2, 3], depth: 3 },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.rows, testCase.cols);
            const final = frames[frames.length - 1]!;
            const expected = referenceScores(
                testCase.rows,
                testCase.cols,
                testCase.moves,
                testCase.depth,
            );
            expect(final.meta["scores"]).toEqual(expected.scores);
            expect(final.meta["bestColumn"]).toBe(expected.bestColumn);
            expect(final.meta["bestScore"]).toBe(expected.bestScore);
        }
    });

    it("finds the immediate win in the default position", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 5, 6);
        const final = frames[frames.length - 1]!;
        expect(final.meta["bestScore"]).toBe(1000);
        expect(final.meta["bestColumn"]).toBe(0);
    });

    it("references every pseudocode line across the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
