/**
 * dropblock.test.ts - Mask construction, seed probability, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, { seedProbability } from "./dropblock";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    expect(frames.length).toBeGreaterThanOrEqual(5);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("DropBlock", () => {
    it("derives gamma from the target kept fraction", () => {
        const input = mod.defaultInput as { grid: number[][]; keep: number; blockSize: number };
        const rows = input.grid.length;
        const cols = input.grid[0]!.length;
        const expected =
            ((1 - input.keep) * rows * cols) /
            (input.blockSize *
                input.blockSize *
                (rows - input.blockSize + 1) *
                (cols - input.blockSize + 1));
        expect(seedProbability(rows, cols, input.keep, input.blockSize)).toBeCloseTo(expected, 12);
        expect(seedProbability(rows, cols, 1, input.blockSize)).toBe(0);
        expect(seedProbability(rows, cols, 0, input.blockSize)).toBeCloseTo(
            (rows * cols) /
                (input.blockSize *
                    input.blockSize *
                    (rows - input.blockSize + 1) *
                    (cols - input.blockSize + 1)),
            12,
        );
    });

    it("zeroes exactly the union of blocks and rescales survivors", () => {
        const input = mod.defaultInput as {
            grid: number[][];
            keep: number;
            blockSize: number;
            seed: number;
        };
        const frames = [...mod.run(input)];
        const rows = input.grid.length;
        const cols = input.grid[0]!.length;
        checkFrames(frames, rows, cols);

        const meta = frames[frames.length - 1]!.meta;
        const centers = meta["centers"] as Array<[number, number]>;
        const mask = meta["mask"] as number[][];
        const output = meta["output"] as number[][];

        const expectedMask = input.grid.map(() => new Array<boolean>(cols).fill(false));
        for (const [r, c] of centers) {
            for (let dr = 0; dr < input.blockSize; dr += 1) {
                for (let dc = 0; dc < input.blockSize; dc += 1) {
                    const rr = r + dr;
                    const cc = c + dc;
                    if (rr < rows && cc < cols) {
                        expectedMask[rr]![cc] = true;
                    }
                }
            }
        }
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                expect(mask[r]![c]).toBe(expectedMask[r]![c] ? 1 : 0);
                expect(output[r]![c]).toBeCloseTo(
                    expectedMask[r]![c] ? 0 : input.grid[r]![c]! / input.keep,
                    12,
                );
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const input = mod.defaultInput as { seed: number };
        const a = [...mod.run(input)].map((frame) => frame.meta);
        const b = [...mod.run(input)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
