/**
 * saddlepoint-approximation.test.ts - Independent quadrature oracle for Phi, gamma CDF, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./saddlepoint-approximation";
import type { VisualFrame } from "@/types";

interface Input {
    sampleSize: number;
    rate: number;
    targets: number[];
}

const pdf = (z: number): number => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

/** Simpson quadrature for the normal CDF, deliberately independent of the module's erf. */
function normalCdfReference(x: number): number {
    const a = -12;
    const b = x;
    if (b <= a) return 0;
    const m = 4000;
    const h = (b - a) / m;
    let sum = 0;
    for (let i = 1; i < m; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * pdf(a + i * h);
    }
    return (h / 3) * (pdf(a) + sum + pdf(b));
}

function gammaCdfReference(x: number, n: number, rate: number): number {
    const scaled = x * rate;
    let term = 1;
    let sum = 1;
    for (let j = 1; j < n; j += 1) {
        term *= scaled / j;
        sum += term;
    }
    return 1 - Math.exp(-scaled) * sum;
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
    });
}

describe("Saddlepoint Approximation", () => {
    it("solves the saddlepoint equation and rebuilds the Lugannani-Rice value", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const compares = frames.filter((frame) => frame.meta["exact"] !== undefined);
        expect(compares.length).toBe(input.targets.length);
        for (const frame of compares) {
            const x = Number(frame.meta["x"]);
            const n = Number(frame.meta["n"]);
            const rate = Number(frame.meta["rate"]);
            const t = Number(frame.meta["t"]);
            const w = Number(frame.meta["w"]);
            const u = Number(frame.meta["u"]);
            const approx = Number(frame.meta["approx"]);
            const exact = Number(frame.meta["exact"]);

            // Closed-form saddlepoint for the exponential family.
            const tExact = rate - n / x;
            expect(t).toBeCloseTo(tExact, 6);

            const legendre = t * x + n * Math.log(1 - t / rate);
            expect(w).toBeCloseTo(Math.sign(t) * Math.sqrt(Math.max(0, 2 * legendre)), 8);
            expect(u).toBeCloseTo(t * Math.sqrt(n / (rate - t) ** 2), 8);

            const expectedApprox =
                Math.abs(w) < 1e-9 || Math.abs(u) < 1e-9
                    ? 0.5
                    : normalCdfReference(w) + pdf(w) * (1 / w - 1 / u);
            expect(approx).toBeCloseTo(Math.max(0, Math.min(1, expectedApprox)), 5);

            expect(exact).toBeCloseTo(gammaCdfReference(x, n, rate), 10);
            expect(Math.abs(approx - exact)).toBeLessThan(0.01);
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
