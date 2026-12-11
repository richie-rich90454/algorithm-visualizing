/** linear-feedback-shift-register.test.ts - Integer reference, period, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./linear-feedback-shift-register";
import type { VisualFrame } from "@/types";

interface Input {
    seed: number[];
    taps: number[];
    steps: number;
}

/** Independent bitmask simulation of the same recurrence. */
function reference(input: Input): { keystream: string; state: number[] } {
    const length = input.seed.length;
    const mask = (1 << length) - 1;
    let value = input.seed.reduce((acc, bit, index) => acc | (bit << index), 0);
    const output: number[] = [];
    for (let step = 0; step < input.steps; step += 1) {
        output.push((value >> (length - 1)) & 1);
        let feedback = 0;
        for (const tap of input.taps) feedback ^= (value >> tap) & 1;
        value = ((value << 1) & mask) | feedback;
    }
    return {
        keystream: output.join(""),
        state: Array.from({ length }, (_, index) => (value >> index) & 1),
    };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBe(input.steps + 3);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(input.seed.length + input.steps);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Linear Feedback Shift Register", () => {
    it("matches the independent bitmask recurrence", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["keystream"]).toBe(expected.keystream);
        expect(last?.["state"]).toEqual(expected.state);
    });

    it("has maximal period 15 for the default four-bit primitive taps", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run({ ...input, steps: 16 })];
        const start = input.seed.join("");
        for (let step = 1; step < 15; step += 1) {
            expect((frames[step + 1]?.meta["state"] as number[]).join("")).not.toBe(start);
        }
        expect((frames[16]?.meta["state"] as number[]).join("")).toBe(start);
        expect(reference({ ...input, steps: 15 }).state).toEqual(input.seed);
    });

    it("is deterministic", () => {
        const input = mod.defaultInput as Input;
        expect(JSON.stringify([...mod.run(input)])).toBe(JSON.stringify([...mod.run(input)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
