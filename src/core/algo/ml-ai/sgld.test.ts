/**
 * sgld.test.ts - Update invariant, posterior accuracy, determinism, and shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./sgld";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Stochastic Gradient Langevin Dynamics", () => {
    it("reconstructs every move from the recorded gradient, noise, and step", () => {
        const frames = [...mod.run({ steps: 12, stepSize: 0.15, seed: 4, mean: 1, std: 2 })];
        checkFrames(frames);
        let previous = Number(frames[0]?.meta["x"]);
        for (let i = 1; i < frames.length - 1; i += 1) {
            const frame = frames[i];
            if (frame?.codeLineNumber !== 4) {
                continue;
            }
            const gradient = Number(frames[i - 3]?.meta["gradient"]);
            const noise = Number(frames[i - 2]?.meta["noise"]);
            const stepSize = Number(frames[i - 1]?.meta["stepSize"]);
            const expected = previous + 0.5 * stepSize * gradient + Math.sqrt(stepSize) * noise;
            expect(Number(frame.meta["x"])).toBeCloseTo(expected, 12);
            previous = Number(frame.meta["x"]);
        }
    });

    it("concentrates near the target mean", () => {
        const frames = [...mod.run({ steps: 400, stepSize: 0.3, seed: 9, mean: 2, std: 1 })];
        const values = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["x"]));
        const tail = values.slice(values.length / 2);
        const mean = tail.reduce((sum, value) => sum + value, 0) / tail.length;
        expect(Math.abs(mean - 2)).toBeLessThan(0.4);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
