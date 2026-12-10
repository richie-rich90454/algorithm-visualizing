/**
 * coupling-from-the-past.test.ts - Exact stationary-frequency oracle, frame
 * shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./coupling-from-the-past";
import type { VisualFrame } from "@/types";

type Input = { transition: number[][]; seed: number; maxDepth: number };

function checkFrames(frames: VisualFrame[], states: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(states);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Coupling From the Past", () => {
    it("samples the exact stationary distribution of the two-state chain", () => {
        const input = mod.defaultInput as Input;
        const stationary0 =
            input.transition[1]![0]! /
            (input.transition[0]![1]! + input.transition[1]![0]!);
        expect(stationary0).toBeCloseTo(0.5, 12);

        const trials = 200;
        let zeros = 0;
        for (let seed = 1; seed <= trials; seed += 1) {
            const frames = [...mod.run({ ...input, seed })];
            checkFrames(frames, input.transition.length);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["exact"]).toBe(true);
            const sample = Number(final?.["sample"]);
            expect(sample).toBeGreaterThanOrEqual(0);
            expect(sample).toBeLessThan(input.transition.length);
            if (sample === 0) {
                zeros += 1;
            }
        }
        const frequency = zeros / trials;
        expect(frequency).toBeGreaterThan(0.4);
        expect(frequency).toBeLessThan(0.6);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
