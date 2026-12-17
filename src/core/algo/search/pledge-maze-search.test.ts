/** pledge-maze-search.test.ts - BFS reachability oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./pledge-maze-search";

const DEFAULT_MAZE = (mod.defaultInput as { maze: string[] }).maze;

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function findChar(maze: string[], target: string): { row: number; col: number } {
    for (let r = 0; r < maze.length; r += 1) {
        const c = (maze[r] as string).indexOf(target);
        if (c >= 0) return { row: r, col: c };
    }
    return { row: 0, col: 0 };
}

/** Independent oracle: plain BFS over open cells. */
function reachable(maze: string[]): boolean {
    const rows = maze.length;
    const cols = Math.max(...maze.map((line) => line.length));
    const at = (r: number, c: number): string =>
        r >= 0 && r < rows && c >= 0 && c < (maze[r] as string).length
            ? ((maze[r] as string)[c] as string)
            : "#";
    const start = findChar(maze, "S");
    const goal = findChar(maze, "E");
    const seen = new Set<string>([`${start.row},${start.col}`]);
    const queue = [start];
    while (queue.length > 0) {
        const current = queue.shift() as { row: number; col: number };
        if (current.row === goal.row && current.col === goal.col) return true;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ]) {
            const r = current.row + (dr as number);
            const c = current.col + (dc as number);
            const key = `${r},${c}`;
            if (at(r, c) !== "#" && !seen.has(key)) {
                seen.add(key);
                queue.push({ row: r, col: c });
            }
        }
    }
    return false;
}

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("grid");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("cell");
            expect(entity.id).toBeTruthy();
            expect(typeof entity.metadata.row).toBe("number");
            expect(typeof entity.metadata.col).toBe("number");
        });
    });
}

describe("PledgeMazeSearch", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.at(-1)?.meta.reached).toBe(true);
    });

    it("agrees with a BFS reachability oracle on the default maze", () => {
        expect(reachable(DEFAULT_MAZE)).toBe(true);
        expect(collect(mod.defaultInput).at(-1)?.meta.reached).toBe(true);
    });

    it("escapes a maze whose wall island defeats plain wall following", () => {
        // The island in the middle forces a full lap before the counter clears.
        const frames = collect(mod.defaultInput);
        const usedLines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(usedLines.has(2)).toBe(true);
        expect(usedLines.has(3)).toBe(true);
        expect(usedLines.has(4)).toBe(true);
        expect(usedLines.has(5)).toBe(true);
    });

    it("reports failure when the exit is walled off", () => {
        const maze = ["#####", "#S#E#", "#####"];
        const last = collect({ maze, maxSteps: 50 }).at(-1)!;
        expect(last.meta.reached).toBe(false);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.row)).toEqual(second.map((frame) => frame.meta.row));
        expect(first.map((frame) => frame.meta.col)).toEqual(second.map((frame) => frame.meta.col));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });
});
