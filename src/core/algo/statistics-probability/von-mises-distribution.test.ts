/**
 * von-mises-distribution.test.ts - Normalization by quadrature, independent
 * Bessel evaluation, moment-equation check, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./von-mises-distribution";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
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

/** Trapezoidal integration of a periodic function over one turn. */
function integrate(f: (theta: number) => number, steps = 20000): number {
    const h = (2 * Math.PI) / steps;
    let sum = 0.5 * (f(0) + f(2 * Math.PI));
    for (let i = 1; i < steps; i += 1) sum += f(i * h);
    return sum * h;
}

describe("Von Mises Circular Distribution", () => {
    it("normalizes the density and matches Bessel I0 by quadrature", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const mu = Number(final["mu"]);
        const kappa = Number(final["kappa"]);
        const i0 = Number(final["I0"]);
        const quadrature =
            integrate((theta) => Math.exp(kappa * Math.cos(theta - mu))) / (2 * Math.PI);
        expect(i0).toBeCloseTo(quadrature, 6);
        const total = integrate(
            (theta) => Math.exp(kappa * Math.cos(theta - mu)) / (2 * Math.PI * i0),
        );
        expect(total).toBeCloseTo(1, 9);
    });

    it("fits the moment equation and recovers the mean direction", () => {
        const angles = [0.4, 0.6, 0.9, 1.1, 1.3, 1.5, 1.7];
        const frames = [...mod.run({ angles, bins: 16, iterations: 30 })];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const kappa = Number(final["kappa"]);
        const r = Number(final["R"]);
        const mu = Number(final["mu"]);
        const i0 = Number(final["I0"]);
        const a = integrate(
            (theta) =>
                (Math.cos(theta - mu) * Math.exp(kappa * Math.cos(theta - mu))) /
                (2 * Math.PI * i0),
        );
        expect(a).toBeCloseTo(r, 6);
        const expectedMu = Math.atan2(
            angles.reduce((s, a2) => s + Math.sin(a2), 0),
            angles.reduce((s, a2) => s + Math.cos(a2), 0),
        );
        expect(mu).toBeCloseTo(expectedMu, 12);
    });

    it("increases concentration with tighter data", () => {
        const wide = [...mod.run({ angles: [0, 1.5, 3, 4.5], bins: 8 })].at(-1)!.meta;
        const tight = [...mod.run({ angles: [1.0, 1.05, 1.1, 1.15], bins: 8 })].at(-1)!.meta;
        expect(Number(tight["kappa"])).toBeGreaterThan(Number(wide["kappa"]));
        expect(Number(tight["R"])).toBeGreaterThan(Number(wide["R"]));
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
