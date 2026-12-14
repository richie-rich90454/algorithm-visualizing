/**
 * ties-merging.test.ts - Independent TIES oracle, frame shape, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./ties-merging";
import type { VisualFrame } from "@/types";

interface Input {
    base: number[];
    tasks: number[][];
    keepRatio: number;
}

/** Reimplement trim, sign election, and merge from the definition. */
function oracle(input: Input): number[] {
    const m = input.base.length;
    const keep = Math.max(1, Math.ceil(input.keepRatio * m));
    const trimmed = input.tasks.map((vector) => {
        const ranked = vector
            .map((value, index) => ({ value, index }))
            .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || a.index - b.index);
        const kept = new Set(ranked.slice(0, keep).map((entry) => entry.index));
        return vector.map((value, index) => (kept.has(index) ? value : 0));
    });
    return input.base.map((base, parameter) => {
        const values = trimmed.map((vector) => vector[parameter] ?? 0);
        const total = values.reduce((acc, value) => acc + value, 0);
        const sign = Math.sign(total);
        const agreeing = values.filter((value) => value !== 0 && Math.sign(value) === sign);
        const merged = agreeing.length
            ? agreeing.reduce((acc, value) => acc + value, 0) / agreeing.length
            : 0;
        return base + merged;
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.every((entity) => typeof entity.metadata["row"] === "number")).toBe(
            true,
        );
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    expect(used.size).toBe(mod.pseudocode?.length);
}

describe("TIES Merging", () => {
    it("matches an independent merge oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = oracle(input);
        const final = frames[frames.length - 1]?.meta["final"] as number[];
        expected.forEach((value, index) => {
            expect(final[index]).toBeCloseTo(value, 9);
        });
    });

    it("zeroes parameters with no agreeing entries", () => {
        const input: Input = {
            base: [0, 0],
            tasks: [
                [1, -1],
                [-1, 1],
            ],
            keepRatio: 1,
        };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta["final"] as number[];
        expect(final[0]).toBeCloseTo(0, 9);
        expect(final[1]).toBeCloseTo(0, 9);
    });

    it("produces identical frames on repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
