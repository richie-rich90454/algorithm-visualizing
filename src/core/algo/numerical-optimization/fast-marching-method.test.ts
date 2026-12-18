/**
 * fast-marching-method.test.ts - Euclidean comparison, axis exactness,
 * Lipschitz check, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./fast-marching-method";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size * size);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["size"]).toBe(size);
    });
}

/** Distance to the source of one entity, from the frame's metadata. */
function fieldOf(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1]!;
    const size = Number(last.meta["size"]);
    const field: number[][] = Array.from({ length: size }, () =>
        Array.from({ length: size }, () => 0),
    );
    for (const entity of last.entities) {
        const row = Number(entity.metadata["row"]);
        const col = Number(entity.metadata["col"]);
        (field[row] as number[])[col] = Number(entity.metadata["distance"]);
    }
    return field;
}

describe("Fast Marching Method", () => {
    it("is exact along the grid axes through the source", () => {
        const frames = [...mod.run({ size: 9 })];
        checkFrames(frames, 9);
        const field = fieldOf(frames);
        const sourceRow = Number(frames[0]!.meta["sourceRow"]);
        const sourceCol = Number(frames[0]!.meta["sourceCol"]);
        for (let k = 0; k < 9; k += 1) {
            expect(field[sourceRow]![k]!).toBeCloseTo(Math.abs(k - sourceCol), 9);
            expect(field[k]![sourceCol]!).toBeCloseTo(Math.abs(k - sourceRow), 9);
        }
    });

    it("stays above Euclidean distance and close to it", () => {
        const frames = [...mod.run({ size: 9, spacing: 1 })];
        const field = fieldOf(frames);
        const sourceRow = Number(frames[0]!.meta["sourceRow"]);
        const sourceCol = Number(frames[0]!.meta["sourceCol"]);
        let worst = 0;
        let worstFar = 0;
        for (let row = 0; row < 9; row += 1) {
            for (let col = 0; col < 9; col += 1) {
                const euclidean = Math.hypot(row - sourceRow, col - sourceCol);
                const value = field[row]![col]!;
                expect(value).toBeGreaterThanOrEqual(euclidean - 1e-9);
                expect(value).toBeLessThanOrEqual(
                    Math.abs(row - sourceRow) + Math.abs(col - sourceCol) + 1e-9,
                );
                if (euclidean > 0.5)
                    worst = Math.max(worst, Math.abs(value - euclidean) / euclidean);
                if (euclidean > 2)
                    worstFar = Math.max(worstFar, Math.abs(value - euclidean) / euclidean);
            }
        }
        expect(worst).toBeLessThan(0.25);
        // First-order upwind error is largest along diagonals; it shrinks
        // relative to the true distance as points get farther from the source.
        expect(worstFar).toBeLessThan(0.2);
    });

    it("has a Lipschitz distance field with all cells settled", () => {
        const frames = [...mod.run({ size: 7, spacing: 1 })];
        const field = fieldOf(frames);
        const last = frames[frames.length - 1]!.meta;
        expect(last["complete"]).toBe(true);
        expect(last["settled"]).toBe(49);
        for (let row = 0; row < 7; row += 1) {
            for (let col = 0; col < 7; col += 1) {
                if (col + 1 < 7)
                    expect(Math.abs(field[row]![col]! - field[row]![col + 1]!)).toBeLessThanOrEqual(
                        1.5,
                    );
                if (row + 1 < 7)
                    expect(Math.abs(field[row]![col]! - field[row + 1]![col]!)).toBeLessThanOrEqual(
                        1.5,
                    );
            }
        }
    });

    it("scales linearly with the spacing", () => {
        const coarse = fieldOf([...mod.run({ size: 7, spacing: 1 })]);
        const fine = fieldOf([...mod.run({ size: 7, spacing: 2 })]);
        for (let row = 0; row < 7; row += 1) {
            for (let col = 0; col < 7; col += 1) {
                expect(fine[row]![col]!).toBeCloseTo(2 * coarse[row]![col]!, 9);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
