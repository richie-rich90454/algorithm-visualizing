/**
 * krichevsky-trofimov-estimator.test.ts - Closed-form probability and redundancy.
 */

import { describe, expect, it } from "vitest";
import mod from "./krichevsky-trofimov-estimator";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(6);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("krichevsky-trofimov");
        expect(Number(frame.meta["p1"]) + Number(frame.meta["p0"])).toBeCloseTo(1, 9);
    });
}

/** Closed form: prod(i+1/2) for ones times prod(j+1/2) for zeros over n!. */
function ktProbability(bits: number[]): number {
    const ones = bits.filter((bit) => bit === 1).length;
    const zeros = bits.length - ones;
    let numerator = 1;
    for (let i = 0; i < ones; i += 1) numerator *= i + 0.5;
    for (let j = 0; j < zeros; j += 1) numerator *= j + 0.5;
    let factorial = 1;
    for (let t = 1; t <= bits.length; t += 1) factorial *= t;
    return numerator / factorial;
}

describe("Krichevsky-Trofimov Estimator", () => {
    it("matches the closed-form KT probability and code length", () => {
        const bits = [1, 0, 1, 1, 0, 0, 1];
        const frames = [...mod.run({ bits })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        const expected = ktProbability(bits);
        expect(Number(meta?.["probability"])).toBeCloseTo(expected, 9);
        expect(Number(meta?.["codeLength"])).toBeCloseTo(-Math.log2(expected), 6);
    });

    it("stays within the KT redundancy bound", () => {
        const bits = [1, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1];
        const frames = [...mod.run({ bits })];
        const meta = frames[frames.length - 1]?.meta;
        const n = bits.length;
        const p = bits.filter((bit) => bit === 1).length / n;
        const empirical = p > 0 && p < 1 ? -n * (p * Math.log2(p) + (1 - p) * Math.log2(1 - p)) : 0;
        const redundancy = Number(meta?.["codeLength"]) - empirical;
        expect(redundancy).toBeLessThanOrEqual(0.5 * Math.log2(n) + 1);
    });

    it("gives a probability in (0, 1] for every string", () => {
        for (const bits of [[0], [1], [0, 0, 0], [1, 1, 0, 1, 0]]) {
            const frames = [...mod.run({ bits })];
            const probability = Number(frames[frames.length - 1]?.meta["probability"]);
            expect(probability).toBeGreaterThan(0);
            expect(probability).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
