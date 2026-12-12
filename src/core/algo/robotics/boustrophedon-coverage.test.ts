/**
 * boustrophedon-coverage.test.ts - Independent coverage and path-validity
 * oracle, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./boustrophedon-coverage";
import type { VisualFrame } from "@/types";

interface Input {
    grid: number[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Boustrophedon coverage", () => {
    const input = mod.defaultInput as Input;
    const height = input.grid.length;
    const width = input.grid[0]?.length ?? 0;
    const isFree = (x: number, y: number): boolean => input.grid[y]?.[x] === 0;

    it("covers every free cell and nothing else", () => {
        const frames = collect(input);
        const visited = new Set<string>();
        for (const frame of frames) {
            const [x, y] = frame.meta["robot"] as number[];
            expect(isFree(x!, y!)).toBe(true);
            visited.add(`${x},${y}`);
        }
        const freeCells = new Set<string>();
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                if (isFree(x, y)) freeCells.add(`${x},${y}`);
            }
        }
        expect(visited).toEqual(freeCells);
        const check = frames.find((f) => f.meta["complete"] !== undefined)!;
        expect(check.meta["complete"]).toBe(true);
        expect(Number(check.meta["covered"])).toBe(freeCells.size);
    });

    it("moves one grid step at a time without crossing obstacles", () => {
        const frames = collect(input);
        let previous: number[] | null = null;
        for (const frame of frames) {
            const position = frame.meta["robot"] as number[];
            if (previous) {
                const dx = Math.abs(position[0]! - previous[0]!);
                const dy = Math.abs(position[1]! - previous[1]!);
                expect(dx + dy === 0 || dx + dy === 1).toBe(true);
            }
            previous = position;
        }
    });

    it("stays on free cells even when the workspace has a wall", () => {
        const grid: number[][] = [
            [0, 0, 0, 0, 0],
            [0, 1, 1, 1, 0],
            [0, 0, 0, 0, 0],
        ];
        const frames = collect({ grid });
        for (const frame of frames) {
            const [x, y] = frame.meta["robot"] as number[];
            expect(grid[y!]?.[x!]).toBe(0);
        }
        expect(frames.find((f) => f.meta["complete"] !== undefined)!.meta["complete"]).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(width * height);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic, bounded, and terminates", () => {
        const first = collect(input);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
