/**
 * energy-distance-two-sample.test.ts - Brute-force triple-loop oracle,
 * invariance, null behavior, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./energy-distance-two-sample";
import type { VisualFrame } from "@/types";

type Input = { sampleX: number[]; sampleY: number[]; permutations: number; seed: number };

/** Direct definition with three nested loops over the pooled values. */
function bruteForce(x: number[], y: number[]): number {
    let cross = 0;
    for (const a of x) {
        for (const b of y) {
            cross += Math.abs(a - b);
        }
    }
    cross /= Math.max(1, x.length * y.length);
    let withinX = 0;
    for (let i = 0; i < x.length; i += 1) {
        for (let j = 0; j < x.length; j += 1) {
            if (i !== j) {
                withinX += Math.abs(x[i]! - x[j]!);
            }
        }
    }
    withinX /= Math.max(1, x.length * (x.length - 1));
    let withinY = 0;
    for (let i = 0; i < y.length; i += 1) {
        for (let j = 0; j < y.length; j += 1) {
            if (i !== j) {
                withinY += Math.abs(y[i]! - y[j]!);
            }
        }
    }
    withinY /= Math.max(1, y.length * (y.length - 1));
    return 2 * cross - withinX - withinY;
}

function checkFrames(frames: VisualFrame[], pooled: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(pooled);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Energy Distance Two-Sample Test", () => {
    it("matches the brute-force definition", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.sampleX.length + input.sampleY.length);
        const observed = Number(frames[frames.length - 1]?.meta["observed"]);
        expect(observed).toBeCloseTo(bruteForce(input.sampleX, input.sampleY), 6);
    });

    it("matches the brute-force value for identical samples and is order invariant", () => {
        const values = [1.5, 2.5, 3.5, 4.5];
        const same = [...mod.run({ sampleX: values, sampleY: values, permutations: 5, seed: 2 })];
        expect(Number(same[same.length - 1]?.meta["observed"])).toBeCloseTo(
            bruteForce(values, values),
            5,
        );

        const input = mod.defaultInput as Input;
        const forward = [...mod.run(input)];
        const reversed = [...mod.run({
            ...input,
            sampleX: [...input.sampleX].reverse(),
            sampleY: [...input.sampleY].reverse(),
        })];
        expect(Number(reversed[reversed.length - 1]?.meta["observed"])).toBeCloseTo(
            Number(forward[forward.length - 1]?.meta["observed"]),
            9,
        );
    });

    it("reports a valid permutation p-value", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const pValue = Number(final?.["pValue"]);
        expect(pValue).toBeGreaterThan(0);
        expect(pValue).toBeLessThanOrEqual(1);
        expect(Number(final?.["count"])).toBeGreaterThanOrEqual(0);
        expect(Number(final?.["count"])).toBeLessThanOrEqual(Number(final?.["permutations"]));
    });

    it("is deterministic and terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const first = [...generator];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.meta)).toEqual(second.map((frame) => frame.meta));
        expect(generator.next().done).toBe(true);
    });
});
