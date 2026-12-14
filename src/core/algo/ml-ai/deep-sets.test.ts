/**
 * deep-sets.test.ts - Independent set-function oracle, permutation invariance,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./deep-sets";
import type { VisualFrame } from "@/types";

interface Input {
    set: number[];
    outWeight: number[];
    bias: number;
}

/** Direct evaluation of the set function, independent of the frame pipeline. */
function oracle(input: Input): number {
    const total = input.set.reduce((acc, x) => acc + x, 0);
    const squares = input.set.reduce((acc, x) => acc + x * x, 0);
    return (input.outWeight[0] ?? 0) * total + (input.outWeight[1] ?? 0) * squares + input.bias;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.every((entity) => typeof entity.metadata["row"] === "number")).toBe(
            true,
        );
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Deep Sets", () => {
    it("matches the direct set-function oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["output"])).toBeCloseTo(oracle(input), 9);
    });

    it("is invariant to the order of the set", () => {
        const input = mod.defaultInput as Input;
        const forward = [...mod.run(input)].at(-1)?.meta["output"];
        const reversed = [...mod.run({ ...input, set: [...input.set].reverse() })].at(-1)?.meta[
            "output"
        ];
        expect(Number(reversed)).toBeCloseTo(Number(forward), 12);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.description);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.description);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
