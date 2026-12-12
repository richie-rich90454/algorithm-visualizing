/**
 * gompertz-distribution.test.ts - Independent quadrature of the density and
 * survival, median identity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gompertz-distribution";
import type { VisualFrame } from "@/types";

interface Input {
    eta: number;
    b: number;
    points: number;
}

function survival(x: number, input: Input): number {
    return Math.exp(-(input.eta / input.b) * (Math.exp(input.b * x) - 1));
}

function density(x: number, input: Input): number {
    return input.eta * Math.exp(input.b * x) * survival(x, input);
}

/** Trapezoidal integration on a fine uniform grid. */
function integrate(f: (x: number) => number, high: number, dx: number): number {
    let total = 0;
    for (let x = 0; x < high; x += dx) {
        total += ((f(x) + f(x + dx)) / 2) * dx;
    }
    return total;
}

function checkFrames(frames: VisualFrame[], points: number): void {
    expect(frames.length).toBeGreaterThan(points);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.entities.length).toBeLessThanOrEqual(points);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Gompertz Distribution", () => {
    it("has a normalized density and consistent CDF and hazard", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points);
        const mass = integrate((x) => density(x, input), 40, 0.001);
        expect(mass).toBeCloseTo(1, 6);
        let previous = 0;
        for (const frame of frames) {
            if (typeof frame.meta["cdf"] !== "number") {
                continue;
            }
            const x = Number(frame.meta["x"]);
            const F = Number(frame.meta["cdf"]);
            const f = Number(frame.meta["pdf"]);
            const h = Number(frame.meta["hazard"]);
            const S = Number(frame.meta["survival"]);
            expect(F).toBeGreaterThanOrEqual(previous);
            previous = F;
            expect(F).toBeCloseTo(1 - S, 12);
            expect(h).toBeCloseTo(f / S, 10);
            expect(f).toBeCloseTo(density(x, input), 10);
        }
    });

    it("matches the integrated mean, variance, and the median identity", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const mean = integrate((x) => survival(x, input), 40, 0.001);
        const second = 2 * integrate((x) => x * survival(x, input), 40, 0.001);
        expect(Number(final?.["mean"])).toBeCloseTo(mean, 4);
        expect(Number(final?.["variance"])).toBeCloseTo(second - mean * mean, 4);
        const median = Number(final?.["median"]);
        expect(1 - survival(median, input)).toBeCloseTo(0.5, 12);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta["cdf"]);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta["cdf"]);
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
