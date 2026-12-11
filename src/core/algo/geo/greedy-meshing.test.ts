/**
 * greedy-meshing.test.ts – rectangle partition oracle, greedy maximality,
 * frame shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./greedy-meshing";
import type { VisualFrame } from "@/types";

type Grid = number[][];
interface Rect {
    row: number;
    col: number;
    height: number;
    width: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalRectangles(frames: VisualFrame[]): Rect[] {
    return (frames[frames.length - 1]?.meta["rectangles"] as unknown as Rect[]) ?? [];
}

describe("GreedyMeshing", () => {
    it("partitions exactly the filled cells", () => {
        const grid = (mod.defaultInput as { grid: Grid }).grid;
        const frames = collect(mod.defaultInput);
        const rectangles = finalRectangles(frames);
        const rows = grid.length;
        const cols = grid[0]?.length ?? 0;

        const filled = new Set<string>();
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if ((grid[r]?.[c] ?? 0) !== 0) filled.add(`${r},${c}`);
            }
        }

        const covered = new Set<string>();
        for (const rect of rectangles) {
            expect(rect.row).toBeGreaterThanOrEqual(0);
            expect(rect.col).toBeGreaterThanOrEqual(0);
            expect(rect.row + rect.height).toBeLessThanOrEqual(rows);
            expect(rect.col + rect.width).toBeLessThanOrEqual(cols);
            expect(rect.width).toBeGreaterThan(0);
            expect(rect.height).toBeGreaterThan(0);
            for (let r = rect.row; r < rect.row + rect.height; r += 1) {
                for (let c = rect.col; c < rect.col + rect.width; c += 1) {
                    const key = `${r},${c}`;
                    expect(filled.has(key)).toBe(true);
                    expect(covered.has(key)).toBe(false);
                    covered.add(key);
                }
            }
        }
        expect(covered).toEqual(filled);
    });

    it("emits rectangles in canonical greedy order", () => {
        const grid = (mod.defaultInput as { grid: Grid }).grid;
        const rows = grid.length;
        const cols = grid[0]?.length ?? 0;
        const filled = (r: number, c: number): boolean =>
            r >= 0 && r < rows && c >= 0 && c < cols && (grid[r]?.[c] ?? 0) !== 0;

        const covered = new Set<string>();
        for (const rect of finalRectangles(collect(mod.defaultInput))) {
            let first: string | null = null;
            for (let r = 0; r < rows && first === null; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    if (filled(r, c) && !covered.has(`${r},${c}`)) {
                        first = `${r},${c}`;
                        break;
                    }
                }
            }
            expect(`${rect.row},${rect.col}`).toBe(first);

            let width = 0;
            while (filled(rect.row, rect.col + width) && !covered.has(`${rect.row},${rect.col + width}`)) {
                width += 1;
            }
            expect(rect.width).toBe(width);

            let height = 1;
            const stripFree = (r: number): boolean => {
                for (let w = 0; w < width; w += 1) {
                    if (!filled(r, rect.col + w) || covered.has(`${r},${rect.col + w}`)) return false;
                }
                return true;
            };
            while (rect.row + height < rows && stripFree(rect.row + height)) {
                height += 1;
            }
            expect(rect.height).toBe(height);

            for (let r = rect.row; r < rect.row + rect.height; r += 1) {
                for (let c = rect.col; c < rect.col + rect.width; c += 1) {
                    covered.add(`${r},${c}`);
                }
            }
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const grid = (mod.defaultInput as { grid: Grid }).grid;
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(grid.length * (grid[0]?.length ?? 0));
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("handles an empty grid and terminates", () => {
        const frames = collect({ grid: [[0, 0], [0, 0]] });
        expect(frames.length).toBeGreaterThan(0);
        expect(finalRectangles(frames)).toEqual([]);
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
