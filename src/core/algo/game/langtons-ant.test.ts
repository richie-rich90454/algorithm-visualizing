/** langtons-ant.test.ts - Boolean-grid oracle, torus legality, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./langtons-ant";
import type { VisualFrame } from "@/types";

interface AntInput {
    rows: number;
    cols: number;
    steps: number;
    row: number;
    col: number;
    direction: number;
}

/** Independent oracle with an explicit boolean grid and turn tables. */
function reference({ rows, cols, steps, row, col, direction }: AntInput): {
    black: Set<string>;
    row: number;
    col: number;
    direction: number;
} {
    const grid: boolean[][] = Array.from({ length: rows }, () =>
        new Array<boolean>(cols).fill(false),
    );
    const turnRight = [1, 2, 3, 0];
    const turnLeft = [3, 0, 1, 2];
    const dr = [-1, 0, 1, 0];
    const dc = [0, 1, 0, -1];
    let r = row;
    let c = col;
    let dir = direction;
    for (let s = 0; s < steps; s += 1) {
        const isBlack = grid[r]?.[c] === true;
        if (isBlack) {
            dir = turnLeft[dir] as number;
            (grid[r] as boolean[])[c] = false;
        } else {
            dir = turnRight[dir] as number;
            (grid[r] as boolean[])[c] = true;
        }
        r = (r + (dr[dir] as number) + rows) % rows;
        c = (c + (dc[dir] as number) + cols) % cols;
    }
    const black = new Set<string>();
    grid.forEach((line, rr) => line.forEach((value, cc) => value && black.add(`${rr},${cc}`)));
    return { black, row: r, col: c, direction: dir };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(rows * cols);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("Langton's Ant", () => {
    it("matches the boolean-grid oracle on the default input", () => {
        const input = mod.defaultInput as AntInput;
        const frames = drain(input);
        checkFrames(frames, input.rows, input.cols);
        const final = frames[frames.length - 1]!;
        const expected = reference(input);
        expect(new Set(final.meta["blackCells"] as string[])).toEqual(expected.black);
        expect(final.meta["blackCount"]).toBe(expected.black.size);
        expect(final.meta["row"]).toBe(expected.row);
        expect(final.meta["col"]).toBe(expected.col);
        expect(final.meta["direction"]).toBe(expected.direction);
    });

    it("stays on the torus for a long walk", () => {
        const input: AntInput = { rows: 5, cols: 7, steps: 120, row: 0, col: 0, direction: 3 };
        const frames = drain(input);
        const expected = reference(input);
        const final = frames[frames.length - 1]!;
        expect(final.meta["row"]).toBe(expected.row);
        expect(final.meta["col"]).toBe(expected.col);
        expect(new Set(final.meta["blackCells"] as string[])).toEqual(expected.black);
    });

    it("paints a white cell before leaving it", () => {
        const frames = drain({ rows: 4, cols: 4, steps: 1, row: 1, col: 1, direction: 0 });
        const painted = frames[frames.length - 1]!;
        expect(new Set(painted.meta["blackCells"] as string[])).toEqual(new Set(["1,1"]));
        expect(painted.meta["row"]).toBe(1);
        expect(painted.meta["col"]).toBe(2);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
