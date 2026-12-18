/** othello-reversi.test.ts - Independent rule replay, greedy check, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./othello-reversi";
import type { VisualFrame } from "@/types";

const SIZE = 8;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const DIRECTIONS: Array<[number, number]> = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
];

function referenceFlips(board: number[], player: number, index: number): number[] {
    if (board[index] !== EMPTY) return [];
    const opponent = player === BLACK ? WHITE : BLACK;
    const row = Math.floor(index / SIZE);
    const col = index % SIZE;
    const result: number[] = [];
    for (const [dr, dc] of DIRECTIONS) {
        const line: number[] = [];
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === opponent) {
            line.push(r * SIZE + c);
            r += dr;
            c += dc;
        }
        if (
            line.length > 0 &&
            r >= 0 &&
            r < SIZE &&
            c >= 0 &&
            c < SIZE &&
            board[r * SIZE + c] === player
        ) {
            result.push(...line);
        }
    }
    return result;
}

function referenceMoves(
    board: number[],
    player: number,
): Array<{ index: number; flips: number[] }> {
    const moves: Array<{ index: number; flips: number[] }> = [];
    for (let index = 0; index < board.length; index += 1) {
        const flips = referenceFlips(board, player, index);
        if (flips.length > 0) moves.push({ index, flips });
    }
    return moves;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(SIZE * SIZE);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Othello (Reversi)", () => {
    it("replays every move against an independent rules engine", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const first = frames[0]!.meta;
        let board = [...(first["board"] as number[])];
        let turn = Number(first["turn"]);
        let chosen = -1;

        for (const frame of frames.slice(1)) {
            const phase = String(frame.meta["phase"]);
            const shown = frame.meta["board"] as number[];
            if (phase === "legal") {
                expect(shown).toEqual(board);
                expect(Number(frame.meta["legalCount"])).toBe(referenceMoves(board, turn).length);
            } else if (phase === "choose") {
                const moves = referenceMoves(board, turn);
                const move = Number(frame.meta["move"]);
                const found = moves.find((entry) => entry.index === move);
                expect(found).toBeDefined();
                const best = Math.max(...moves.map((entry) => entry.flips.length));
                expect(found!.flips.length).toBe(best);
                chosen = move;
            } else if (phase === "place") {
                expect(board[chosen]).toBe(EMPTY);
            } else if (phase === "flip") {
                const expectedFlips = referenceFlips(board, turn, chosen);
                expect((frame.meta["flips"] as number[]).slice().sort((a, b) => a - b)).toEqual(
                    expectedFlips.slice().sort((a, b) => a - b),
                );
                const expected = [...board];
                expected[chosen] = turn;
                for (const index of expectedFlips) expected[index] = turn;
                expect(shown).toEqual(expected);
                board = expected;
                turn = turn === BLACK ? WHITE : BLACK;
            } else if (phase === "pass") {
                expect(referenceMoves(board, turn).length).toBe(0);
                turn = turn === BLACK ? WHITE : BLACK;
            } else if (phase === "final") {
                expect(referenceMoves(board, turn).length).toBe(0);
                expect(referenceMoves(board, turn === BLACK ? WHITE : BLACK).length).toBe(0);
            } else if (phase === "done") {
                const black = board.filter((disc) => disc === BLACK).length;
                const white = board.filter((disc) => disc === WHITE).length;
                expect(Number(frame.meta["black"])).toBe(black);
                expect(Number(frame.meta["white"])).toBe(white);
            }
        }
    });

    it("keeps the disc count growing by exactly one per move", () => {
        const frames = [...mod.run(mod.defaultInput)];
        let previous = (frames[0]!.meta["board"] as number[]).filter(
            (disc) => disc !== EMPTY,
        ).length;
        for (const frame of frames) {
            if (String(frame.meta["phase"]) !== "flip") continue;
            const occupied = (frame.meta["board"] as number[]).filter(
                (disc) => disc !== EMPTY,
            ).length;
            expect(occupied).toBe(previous + 1);
            previous = occupied;
        }
    });

    it("handles a position where neither player can move", () => {
        const board = new Array<number>(SIZE * SIZE).fill(EMPTY);
        board[27] = BLACK;
        const frames = [...mod.run({ board, player: WHITE })];
        expect(frames.length).toBeGreaterThan(0);
        const phases = frames.map((frame) => String(frame.meta["phase"]));
        expect(phases).toContain("final");
        expect(phases).toContain("done");
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
