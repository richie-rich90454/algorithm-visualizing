/**
 * tetrachoric-correlation.test.ts - Independent quadrant integration, frames.
 */

import { describe, expect, it } from "vitest";
import mod, { normalCdf } from "./tetrachoric-correlation";
import type { VisualFrame } from "@/types";

/** Bivariate normal quadrant probability by a direct two-dimensional Simpson rule. */
function bivariateCdf2d(h: number, k: number, rho: number): number {
    const low = -8;
    const intervals = 160;
    const hx = (h - low) / intervals;
    const hy = (k - low) / intervals;
    const scale = 1 / (2 * Math.PI * Math.sqrt(1 - rho * rho));
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = low + i * hx;
        const wx = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        for (let j = 0; j <= intervals; j += 1) {
            const y = low + j * hy;
            const wy = j === 0 || j === intervals ? 1 : j % 2 === 1 ? 4 : 2;
            const q = x * x - 2 * rho * x * y + y * y;
            sum += wx * wy * Math.exp(-q / (2 * (1 - rho * rho)));
        }
    }
    return ((sum * hx * hy) / 9) * scale;
}

function checkFrames(frames: VisualFrame[]): void {
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(15);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seenLines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("TetrachoricCorrelation", () => {
    it("returns zero for a table that factors into its margins", () => {
        const frames = [...mod.run({ a: 25, b: 25, c: 25, d: 25 })];
        checkFrames(frames);
        expect(Math.abs(Number(frames[frames.length - 1]!.meta["rho"]))).toBeLessThan(1e-3);
    });

    it("reproduces the observed cell under the fitted latent normal", () => {
        const input = mod.defaultInput as { a: number; b: number; c: number; d: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const rho = Number(meta["rho"]);
        const h = Number(meta["h"]);
        const k = Number(meta["k"]);
        const n = input.a + input.b + input.c + input.d;
        expect(rho).toBeGreaterThan(-1);
        expect(rho).toBeLessThan(1);
        expect(bivariateCdf2d(h, k, rho)).toBeCloseTo(input.a / n, 2);
        expect(normalCdf(h)).toBeCloseTo((input.a + input.b) / n, 5);
        expect(normalCdf(k)).toBeCloseTo((input.a + input.c) / n, 5);
    });

    it("moves with the strength of association", () => {
        const strong = [...mod.run({ a: 40, b: 10, c: 10, d: 40 })];
        const weak = [...mod.run({ a: 25, b: 25, c: 25, d: 25 })];
        expect(Number(strong[strong.length - 1]!.meta["rho"])).toBeGreaterThan(0.5);
        expect(Number(weak[weak.length - 1]!.meta["rho"])).toBeCloseTo(0, 3);
    });

    it("has a normal CDF with known values", () => {
        expect(normalCdf(0)).toBeCloseTo(0.5, 6);
        expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
        expect(normalCdf(-2.5)).toBeCloseTo(0.0062, 4);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const b = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(a).toEqual(b);

        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
