/**
 * wald-test.test.ts - Independent statistic replay, chi-square tail, frame
 * shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wald-test";
import type { VisualFrame } from "@/types";

interface Input {
    successes: number;
    trials: number;
    nullProportion: number;
}

const SQRT_2PI = Math.sqrt(2 * Math.PI);

function density(z: number): number {
    return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/** Independent standard normal CDF by Simpson integration. */
function cdf(z: number): number {
    if (z <= -8) return 0;
    if (z >= 8) return 1;
    const intervals = 2000;
    const h = (z + 8) / intervals;
    let total = density(-8) + density(z);
    for (let i = 1; i < intervals; i += 1) {
        total += (i % 2 === 0 ? 2 : 4) * density(-8 + i * h);
    }
    return (h / 3) * total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect((frame.meta["values"] as number[]).length).toBe(6);
    });
}

describe("Wald test", () => {
    it("matches an independent statistic replay", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const phat = input.successes / input.trials;
        const se = Math.sqrt((phat * (1 - phat)) / input.trials);
        const z = (phat - input.nullProportion) / se;
        const expected = [phat, input.nullProportion, se, z, z * z, 2 * (1 - cdf(Math.abs(z)))];
        const values = frames[frames.length - 1]?.meta["values"] as number[];
        expected.forEach((value, index) => {
            expect(values[index]).toBeCloseTo(value, 6);
        });
    });

    it("keeps the Wald statistic as the square of z", () => {
        const frames = [...mod.run(mod.defaultInput)];
        frames.forEach((frame) => {
            const z = Number(frame.meta["z"]);
            const wald = Number(frame.meta["wald"]);
            expect(wald).toBeCloseTo(z * z, 12);
            expect(Number(frame.meta["pValue"])).toBeGreaterThanOrEqual(0);
            expect(Number(frame.meta["pValue"])).toBeLessThanOrEqual(1);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
