/** Stirling-series oracle, frame shape, coverage, determinism, and termination for Gamma. */
import { describe, expect, it } from "vitest";
import mod from "./gamma-function-lanczos";
import type { VisualFrame } from "@/types";

/** Stirling asymptotic series for gamma, used far from the origin. */
function stirling(z: number): number {
    const inv = 1 / z;
    const series =
        1 +
        inv / 12 +
        inv ** 2 / 288 -
        (139 * inv ** 3) / 51840 -
        (571 * inv ** 4) / 2488320 +
        (163879 * inv ** 5) / 209018880 +
        (5246819 * inv ** 6) / 75246796800 -
        (534703531 * inv ** 7) / 902961561600;
    return Math.sqrt(2 * Math.PI) * Math.pow(z, z - 0.5) * Math.exp(-z) * series;
}

/** Independent oracle: recurrence up to a large argument, then Stirling. */
function referenceGamma(x: number): number {
    const shift = 20;
    let product = 1;
    let y = x;
    for (let i = 0; i < shift; i += 1) {
        product *= y;
        y += 1;
    }
    return stirling(y) / product;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (!coverage) return;
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

function lastGamma(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["gamma"]);
}

describe("Gamma Function (Lanczos)", () => {
    it("matches the independent oracle across the real line", () => {
        for (const x of [0.25, 0.5, 1, 1.5, 2.5, 3.5, 7, 10.75, -0.5, -2.3]) {
            const frames = [...mod.run({ x })];
            checkFrames(frames, x < 0.5);
            const expected = referenceGamma(x);
            const actual = lastGamma(frames);
            expect(Math.abs(actual - expected) / Math.abs(expected)).toBeLessThan(1e-9);
        }
    });

    it("reproduces factorials at positive integers", () => {
        let factorial = 1;
        for (let n = 1; n <= 12; n += 1) {
            if (n > 1) factorial *= n - 1;
            const actual = lastGamma([...mod.run({ x: n })]);
            expect(Math.abs(actual - factorial) / factorial).toBeLessThan(1e-11);
        }
    });

    it("satisfies the reflection identity", () => {
        for (const x of [0.2, 0.4, 1.3, 2.7]) {
            const left = lastGamma([...mod.run({ x })]);
            const right = lastGamma([...mod.run({ x: 1 - x })]);
            expect(left * right).toBeCloseTo(Math.PI / Math.sin(Math.PI * x), 8);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
