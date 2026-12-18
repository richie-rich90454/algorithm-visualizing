/**
 * hex-board-game.test.ts - Independent flood-fill oracle, winning-path
 * validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hex-board-game";
import type { VisualFrame } from "@/types";

const NEIGHBORS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, 1],
    [1, -1],
];

function boardOf(frame: VisualFrame, size: number): number[][] {
    const board = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (const entity of frame.entities) {
        const row = Number(entity.metadata["row"]);
        const col = Number(entity.metadata["col"]);
        if (row >= 0 && col >= 0 && row < size && col < size) {
            (board[row] as number[])[col] = Number(entity.metadata["owner"]);
        }
    }
    return board;
}

/** Independent flood fill from one side to the opposite side. */
function connected(board: number[][], player: number): boolean {
    const size = board.length;
    const seen = new Set<string>();
    const queue: number[][] = [];
    for (let i = 0; i < size; i += 1) {
        const cell = player === 1 ? [0, i] : [i, 0];
        if ((board[cell[0]!]?.[cell[1]!] ?? 0) === player) {
            queue.push(cell);
            seen.add(`${cell[0]},${cell[1]}`);
        }
    }
    while (queue.length > 0) {
        const [row, col] = queue.shift()!;
        if (player === 1 ? row === size - 1 : col === size - 1) return true;
        for (const [dr, dc] of NEIGHBORS) {
            const nr = row + dr!;
            const nc = col + dc!;
            if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
            const key = `${nr},${nc}`;
            if (seen.has(key) || (board[nr]?.[nc] ?? 0) !== player) continue;
            seen.add(key);
            queue.push([nr, nc]);
        }
    }
    return false;
}

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(size * size);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Hex", () => {
    it("matches an independent flood fill on the final board", () => {
        const cases: Array<{ size: number; moves: number[][] }> = [
            mod.defaultInput as { size: number; moves: number[][] },
            {
                size: 3,
                moves: [
                    [0, 0],
                    [1, 0],
                    [0, 2],
                    [1, 1],
                    [2, 2],
                    [1, 2],
                ],
            },
            {
                size: 2,
                moves: [
                    [0, 0],
                    [0, 1],
                    [1, 1],
                    [1, 0],
                ],
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.size);
            const final = frames[frames.length - 1]!;
            const board = boardOf(final, testCase.size);
            const black = connected(board, 1);
            const white = connected(board, 2);
            const winner = Number(final.meta["winner"]);
            if (winner === 0) {
                expect(black || white).toBe(false);
            } else {
                expect(winner === 1 ? black : white).toBe(true);
                expect(winner === 1 ? white : black).toBe(false);
            }
        }
    });

    it("has exactly one winner on a completely filled 2 by 2 board", () => {
        const frames = [
            ...mod.run({
                size: 2,
                moves: [
                    [0, 0],
                    [0, 1],
                    [1, 1],
                    [1, 0],
                ],
            }),
        ];
        const final = frames[frames.length - 1]!;
        const board = boardOf(final, 2);
        expect(board.flat().every((owner) => owner !== 0)).toBe(true);
        const black = connected(board, 1);
        const white = connected(board, 2);
        expect([black, white].filter(Boolean)).toHaveLength(1);
        expect(Number(final.meta["winner"])).toBe(white ? 2 : 1);
    });

    it("reports a winning path that is connected and touches both sides", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!;
        const size = Number(final.meta["size"]);
        const winner = Number(final.meta["winner"]);
        const board = boardOf(final, size);
        const path = final.entities
            .filter((entity) => entity.metadata["winning"])
            .map((entity) => [Number(entity.metadata["row"]), Number(entity.metadata["col"])]);
        expect(path.length).toBeGreaterThan(0);
        expect(path.length).toBe(Number(final.meta["pathLength"]));
        for (const [row, col] of path) {
            expect(board[row!]?.[col!]).toBe(winner);
        }
        const touchesStart = path.some(([row, col]) => (winner === 1 ? row === 0 : col === 0));
        const touchesEnd = path.some(([row, col]) =>
            winner === 1 ? row === size - 1 : col === size - 1,
        );
        expect(touchesStart).toBe(true);
        expect(touchesEnd).toBe(true);
    });

    it("never places two stones on the same cell", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const size = Number(frames[0]?.meta["size"]);
        let previous = boardOf(frames[0]!, size);
        for (const frame of frames.slice(1)) {
            const board = boardOf(frame, size);
            let added = 0;
            for (let row = 0; row < size; row += 1) {
                for (let col = 0; col < size; col += 1) {
                    const before = previous[row]?.[col] ?? 0;
                    const after = board[row]?.[col] ?? 0;
                    if (before === 0 && after !== 0) added += 1;
                    if (before !== 0) expect(after).toBe(before);
                }
            }
            expect(added).toBeLessThanOrEqual(1);
            previous = board;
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
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
