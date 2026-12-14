/**
 * peg-solitaire.test.ts - Replays the search and checks every jump is legal.
 */

import { describe, expect, it } from "vitest";
import mod from "./peg-solitaire";
import type { VisualFrame } from "@/types";

const ROWS = 5;

function indexOf(row: number, col: number): number {
    return (row * (row + 1)) / 2 + col;
}

function boardOf(frame: VisualFrame): number {
    let board = 0;
    for (const entity of frame.entities) {
        const row = Number(entity.metadata["row"]);
        const col = Number(entity.metadata["col"]);
        if (entity.value === 1) board |= 1 << indexOf(row, col);
    }
    return board >>> 0;
}

function popcount(value: number): number {
    let bits = value;
    let count = 0;
    while (bits > 0) {
        count += bits & 1;
        bits >>>= 1;
    }
    return count;
}

function startBoard(): number {
    let board = 0;
    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col <= row; col += 1) {
            if (!(row === 0 && col === 0)) board |= 1 << indexOf(row, col);
        }
    }
    return board >>> 0;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(15);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("PegSolitaire", () => {
    it("every shown jump is legal and every undo restores the previous board", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(frames[0]!.codeLineNumber).toBe(0);
        expect(boardOf(frames[0]!)).toBe(startBoard());

        let current = startBoard();
        const undoStack: number[] = [];
        for (const frame of frames.slice(1, -1)) {
            const board = boardOf(frame);
            const line = frame.codeLineNumber;
            if (line === 1) {
                const from = Number(frame.meta["from"]);
                const over = Number(frame.meta["over"]);
                const to = Number(frame.meta["to"]);
                expect((current >> from) & 1).toBe(1);
                expect((current >> over) & 1).toBe(1);
                expect((current >> to) & 1).toBe(0);
                const expected = (((current & ~(1 << from)) & ~(1 << over)) | (1 << to)) >>> 0;
                expect(board).toBe(expected);
                undoStack.push(current);
                current = board;
            } else if (line === 3) {
                expect(board).toBe(undoStack.pop());
                current = board;
            } else if (line === 4) {
                expect(board).toBe(current);
            } else if (line === 2) {
                expect(popcount(board)).toBe(1);
                expect(board).toBe(current);
            }
        }

        const final = frames[frames.length - 1]!;
        expect(final.codeLineNumber).toBe(5);
        expect(final.meta["solved"]).toBe(true);
        expect(final.meta["pegs"]).toBe(1);
        expect(popcount(boardOf(final))).toBe(1);

        // Each jump removes one peg, so the solved path has exactly 13 jumps.
        const terminal = frames.find((frame) => frame.codeLineNumber === 2)!;
        expect(terminal.meta["depth"]).toBe(13);
    });

    it("explores failed branches and memoized boards", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.filter((frame) => frame.codeLineNumber === 1).length).toBeGreaterThan(13);
        expect(frames.filter((frame) => frame.codeLineNumber === 3).length).toBeGreaterThan(0);
        expect(frames.filter((frame) => frame.codeLineNumber === 4).length).toBeGreaterThan(0);
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
