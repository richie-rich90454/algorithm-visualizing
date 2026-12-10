/**
 * determinantal-point-process-greedy-map.test.ts - Determinant identity,
 * greedy-choice optimality, brute-force bound, determinism, and frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./determinantal-point-process-greedy-map";
import type { VisualFrame } from "@/types";

type Input = { kernel: number[][]; k: number };

function determinant(matrix: number[][]): number {
    const n = matrix.length;
    const a = matrix.map((row) => [...row]);
    let result = 1;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) {
            return 0;
        }
        if (pivot !== col) {
            [a[col], a[pivot]] = [a[pivot]!, a[col]!];
            result = -result;
        }
        result *= a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / a[col]![col]!;
            for (let j = col; j < n; j += 1) {
                a[row]![j] = a[row]![j]! - factor * a[col]![j]!;
            }
        }
    }
    return result;
}

function submatrix(kernel: number[][], indices: number[]): number[][] {
    return indices.map((row) => indices.map((col) => kernel[row]![col]!));
}

function checkFrames(frames: VisualFrame[], items: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(items);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Determinantal Point Process (Greedy MAP)", () => {
    it("telescopes the chosen gains into the selected determinant", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.kernel.length);
        const final = frames[frames.length - 1]?.meta;
        const selected = final?.["selected"] as number[];
        expect(selected).toHaveLength(input.k);
        expect(new Set(selected).size).toBe(input.k);
        const direct = determinant(submatrix(input.kernel, selected));
        expect(Number(final?.["determinant"])).toBeCloseTo(direct, 4);
        const product = frames
            .filter((frame) => frame.meta["chosen"] !== undefined)
            .reduce((acc, frame) => acc * Number(frame.meta["gain"]), 1);
        expect(product).toBeCloseTo(direct, 6);
    });

    it("picks the maximum available gain at every step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        let latest = (frames[0]?.meta["gains"] as number[]) ?? [];
        let selected: number[] = [];
        for (const frame of frames) {
            if (Array.isArray(frame.meta["gains"])) {
                latest = frame.meta["gains"] as number[];
            }
            if (frame.meta["chosen"] !== undefined) {
                const chosen = Number(frame.meta["chosen"]);
                const gain = Number(frame.meta["gain"]);
                let best = -1;
                for (let i = 0; i < latest.length; i += 1) {
                    if (!selected.includes(i) && (best < 0 || latest[i]! > latest[best]!)) {
                        best = i;
                    }
                }
                expect(chosen).toBe(best);
                expect(gain).toBeCloseTo(Math.max(0, latest[best]!), 9);
                selected = [...selected, chosen];
            }
        }
        expect(selected).toHaveLength(input.k);
    });

    it("cannot beat the exhaustive best subset", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const selected = frames[frames.length - 1]?.meta["selected"] as number[];
        const greedy = determinant(submatrix(input.kernel, selected));
        const n = input.kernel.length;
        let optimal = 0;
        const choose = (start: number, picked: number[]): void => {
            if (picked.length === input.k) {
                optimal = Math.max(optimal, determinant(submatrix(input.kernel, picked)));
                return;
            }
            for (let i = start; i < n; i += 1) {
                choose(i + 1, [...picked, i]);
            }
        };
        choose(0, []);
        expect(greedy).toBeLessThanOrEqual(optimal + 1e-9);
        expect(optimal).toBeGreaterThan(0);
    });

    it("is deterministic and terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        expect(generator.next().done).toBe(true);
    });
});
