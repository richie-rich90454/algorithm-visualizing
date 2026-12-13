/**
 * german-tank.test.ts - Independent estimator oracle, sample validity, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./german-tank";
import type { VisualFrame } from "@/types";

interface Input {
    population: number;
    sampleSize: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("German Tank Problem", () => {
    it("recomputes both estimators from the observed sample", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const sample = final?.["sample"] as number[];
        expect(sample.length).toBe(input.sampleSize);
        expect(new Set(sample).size).toBe(sample.length);
        for (const serial of sample) {
            expect(serial).toBeGreaterThanOrEqual(1);
            expect(serial).toBeLessThanOrEqual(input.population);
            expect(Number.isInteger(serial)).toBe(true);
        }
        const k = sample.length;
        const max = Math.max(...sample);
        const mean = sample.reduce((a, b) => a + b, 0) / k;
        expect(Number(final?.["max"])).toBe(max);
        expect(Number(final?.["estimate"])).toBeCloseTo(max * (1 + 1 / k) - 1, 12);
        expect(Number(final?.["meanEstimate"])).toBeCloseTo(2 * mean - 1, 12);
    });

    it("never estimates below the largest observation", () => {
        for (let seed = 1; seed <= 20; seed += 1) {
            const frames = [...mod.run({ population: 50, sampleSize: 5, seed })];
            const final = frames[frames.length - 1]?.meta;
            expect(Number(final?.["estimate"])).toBeGreaterThanOrEqual(Number(final?.["max"]));
        }
    });

    it("references every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        const used = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
