import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minesweeper-frontier-dp";

function bruteForce(board: string[][]): number {
    const rows = board.length;
    const cols = board[0]?.length ?? 0;
    const hidden: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const raw = board[r]?.[c] ?? ".";
            if (raw < "0" || raw > "8") hidden.push([r, c]);
        }
    }
    let count = 0;
    const total = 1 << hidden.length;
    for (let code = 0; code < total; code += 1) {
        const mine = new Set<string>();
        hidden.forEach(([r, c], index) => {
            if ((code >> index) & 1) mine.add(`${r},${c}`);
        });
        let ok = true;
        for (let r = 0; r < rows && ok; r += 1) {
            for (let c = 0; c < cols && ok; c += 1) {
                const raw = board[r]?.[c] ?? ".";
                if (raw < "0" || raw > "8") continue;
                let around = 0;
                for (let dr = -1; dr <= 1; dr += 1) {
                    for (let dc = -1; dc <= 1; dc += 1) {
                        if (mine.has(`${r + dr},${c + dc}`)) around += 1;
                    }
                }
                if (around !== Number(raw)) ok = false;
            }
        }
        if (ok) count += 1;
    }
    return count;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        used.add(frame.codeLineNumber ?? -1);
    });
    expect(used.size).toBe(lines.length);
}

describe("MinesweeperFrontierDp", () => {
    it("matches exhaustive enumeration of hidden-cell assignments", () => {
        const cases: string[][][] = [
            [
                [".", "1", ".", "."],
                [".", "2", ".", "."],
                [".", "1", ".", "."],
            ],
            [
                ["1", "."],
                [".", "1"],
            ],
            [
                ["0", "0"],
                ["0", "0"],
            ],
            [
                ["1", "1"],
            ],
        ];
        for (const board of cases) {
            const frames = [...mod.run({ board })];
            const final = frames[frames.length - 1];
            expect(Number(final?.meta["count"]), JSON.stringify(board)).toBe(bruteForce(board));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], 3, 4);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        expect(first.length).toBeLessThan(2000);
    });
});
