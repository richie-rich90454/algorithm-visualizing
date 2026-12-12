/** game-of-life.test.ts - Set-based oracle, oscillator checks, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./game-of-life";
import type { VisualFrame } from "@/types";

interface LifeInput {
    rows: number;
    cols: number;
    generations: number;
    cells: Array<[number, number]>;
}

/** Independent oracle: push each live cell's count to its neighbors. */
function nextGeneration(rows: number, cols: number, live: Set<string>): Set<string> {
    const counts = new Map<string, number>();
    for (const key of live) {
        const [r, c] = key.split(",").map(Number) as [number, number];
        for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
                if (dr === 0 && dc === 0) continue;
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                const neighbor = `${nr},${nc}`;
                counts.set(neighbor, (counts.get(neighbor) ?? 0) + 1);
            }
        }
    }
    const out = new Set<string>();
    for (const [key, count] of counts) {
        if (count === 3 || (count === 2 && live.has(key))) out.add(key);
    }
    return out;
}

function reference({ rows, cols, generations, cells }: LifeInput): Set<string> {
    let live = new Set(cells.map(([r, c]) => `${r},${c}`));
    for (let g = 0; g < generations; g += 1) live = nextGeneration(rows, cols, live);
    return live;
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

describe("Conway's Game of Life", () => {
    it("matches the independent oracle on the default input", () => {
        const input = mod.defaultInput as LifeInput;
        const frames = drain(input);
        checkFrames(frames, input.rows, input.cols);
        const final = frames[frames.length - 1]!;
        const expected = reference(input);
        expect(new Set(final.meta["liveCells"] as string[])).toEqual(expected);
        expect(final.meta["population"]).toBe(expected.size);
    });

    it("flips a blinker back after two generations", () => {
        const input = {
            rows: 5,
            cols: 5,
            generations: 2,
            cells: [
                [2, 1],
                [2, 2],
                [2, 3],
            ] as Array<[number, number]>,
        };
        const frames = drain(input);
        const final = frames[frames.length - 1]!;
        expect(new Set(final.meta["liveCells"] as string[])).toEqual(
            new Set(["2,1", "2,2", "2,3"]),
        );
    });

    it("keeps a block still life unchanged", () => {
        const input = {
            rows: 4,
            cols: 4,
            generations: 3,
            cells: [
                [1, 1],
                [1, 2],
                [2, 1],
                [2, 2],
            ] as Array<[number, number]>,
        };
        const final = drain(input).at(-1)!;
        expect(new Set(final.meta["liveCells"] as string[])).toEqual(
            new Set(["1,1", "1,2", "2,1", "2,2"]),
        );
    });

    it("handles an empty grid and zero generations", () => {
        const empty = drain({ rows: 3, cols: 3, generations: 2, cells: [] }).at(-1)!;
        expect(empty.meta["population"]).toBe(0);
        const none = drain({ rows: 3, cols: 3, generations: 0, cells: [[0, 0]] }).at(-1)!;
        expect(new Set(none.meta["liveCells"] as string[])).toEqual(new Set(["0,0"]));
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
