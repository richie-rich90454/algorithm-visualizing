/** signed-reversal-sort.test.ts - Brute-force signed permutations, frame shape, termination. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./signed-reversal-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function values(frame: VisualFrame): number[] {
    return frame.entities.map((entity) => entity.value as number);
}

function magnitudes(frame: VisualFrame): number[] {
    return values(frame)
        .map((value) => Math.abs(value))
        .sort((a, b) => a - b);
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        expect(Array.isArray(frame.edges)).toBe(true);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(entity.id).toBeTruthy();
            expect(typeof entity.label).toBe("string");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function lastFrame(frames: VisualFrame[]): VisualFrame {
    return frames[frames.length - 1] as VisualFrame;
}

function permutations(values: number[]): number[][] {
    if (values.length === 0) {
        return [[]];
    }
    const out: number[][] = [];
    values.forEach((value, index) => {
        const rest = values.filter((_, j) => j !== index);
        for (const tail of permutations(rest)) {
            out.push([value, ...tail]);
        }
    });
    return out;
}

describe("Signed Reversal Sort", () => {
    it("exposes the documented frame shape and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
        expect(values(frames[frames.length - 1]!)).toEqual([1, 2, 3, 4]);
    });

    it("sorts every signed permutation of 1..4 to all-positive order", () => {
        const base = [1, 2, 3, 4];
        let checked = 0;
        for (const perm of permutations(base)) {
            for (let mask = 0; mask < 16; mask += 1) {
                const stack = perm.map((value, index) => ((mask >> index) & 1 ? -value : value));
                const frames = collect(stack);
                const last = frames[frames.length - 1]!;
                expect(values(last)).toEqual([1, 2, 3, 4]);
                for (const frame of frames) {
                    expect(magnitudes(frame)).toEqual([1, 2, 3, 4]);
                }
                checked += 1;
            }
        }
        expect(checked).toBe(24 * 16);
    });

    it("handles duplicates, zeros, and an empty array", () => {
        expect(values(lastFrame(collect([-2, 2, 0, -2, 1])))).toEqual([0, 1, 2, 2, 2]);
        expect(lastFrame(collect([])).entities).toHaveLength(0);
        expect(values(lastFrame(collect([-7])))).toEqual([7]);
    });

    it("is deterministic and terminates", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
