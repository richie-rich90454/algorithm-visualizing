/**
 * conway-maxwell-poisson.test.ts - Independent log-space normalizer,
 * Poisson special case, mean by differentiation, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./conway-maxwell-poisson";
import type { VisualFrame } from "@/types";

/** Independent log-space evaluation of the normalizing constant. */
function referenceZ(lambda: number, nu: number): number {
    let z = 0;
    let logTerm = 0;
    for (let x = 0; x < 600; x += 1) {
        if (x > 0) {
            logTerm += Math.log(lambda) - nu * Math.log(x);
        }
        z += Math.exp(logTerm);
    }
    return z;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(8);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Conway-Maxwell-Poisson Distribution", () => {
    it("matches an independent log-space normalizer and sums to one", () => {
        for (const [lambda, nu] of [
            [2.5, 0.7],
            [1, 1],
            [5, 1.5],
            [0.5, 0.3],
        ] as Array<[number, number]>) {
            const frames = [...mod.run({ lambda, nu, maxX: 10 })];
            checkFrames(frames);
            const final = frames.at(-1)!.meta;
            expect(Number(final["normalizer"])).toBeCloseTo(referenceZ(lambda, nu), 12);
            const pmf = final["probabilities"] as number[];
            expect(pmf.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 14);
        }
    });

    it("reduces to the Poisson law when nu is one", () => {
        const lambda = 2.5;
        const final = [...mod.run({ lambda, nu: 1, maxX: 10 })].at(-1)!.meta;
        expect(Number(final["normalizer"])).toBeCloseTo(Math.exp(lambda), 13);
        const pmf = final["probabilities"] as number[];
        for (let x = 0; x <= 8; x += 1) {
            const poisson =
                (Math.exp(-lambda) * Math.pow(lambda, x)) /
                [1, 1, 2, 6, 24, 120, 720, 5040, 40320][x]!;
            expect(pmf[x]!).toBeCloseTo(poisson, 14);
        }
        expect(Number(final["mean"])).toBeCloseTo(lambda, 12);
        expect(Number(final["variance"])).toBeCloseTo(lambda, 12);
    });

    it("agrees with the derivative of log Z for the mean", () => {
        const lambda = 1.8;
        const nu = 0.6;
        const h = 1e-4;
        const derivative =
            (Math.log(referenceZ(lambda + h, nu)) - Math.log(referenceZ(lambda - h, nu))) / (2 * h);
        const final = [...mod.run({ lambda, nu, maxX: 10 })].at(-1)!.meta;
        expect(Number(final["mean"])).toBeCloseTo(lambda * derivative, 6);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
