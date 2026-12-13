/** Reconstruction oracle, frame shape, determinism, and termination for Yun. */
import { describe, expect, it } from "vitest";
import mod from "./yun-square-free-factorization";
import type { VisualFrame } from "@/types";

interface Factor {
    coeffs: number[];
    multiplicity: number;
}

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent polynomial multiplication over the reals. */
function multiply(a: number[], b: number[]): number[] {
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    a.forEach((x, i) => {
        b.forEach((y, j) => {
            out[i + j] = (out[i + j] ?? 0) + x * y;
        });
    });
    return out;
}

/** Independent exponentiation by repeated multiplication. */
function power(a: number[], k: number): number[] {
    let result = [1];
    for (let i = 0; i < k; i += 1) {
        result = multiply(result, a);
    }
    return result;
}

/** Rebuild f from the reported square-free factors. */
function reconstruct(factors: Factor[]): number[] {
    let result = [1];
    for (const factor of factors) {
        result = multiply(result, power(factor.coeffs, factor.multiplicity));
    }
    return result;
}

describe("Yun Square-Free Factorization", () => {
    it("reconstructs the default polynomial from its factors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        const factors = last.meta["factors"] as unknown as Factor[];
        expect(reconstruct(factors)).toEqual([2, -3, 0, 1]);
    });

    it("splits (x-1)^2 (x+2) into the expected factors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const factors = (frames[frames.length - 1] as VisualFrame).meta["factors"] as unknown as Factor[];
        const byMultiplicity = new Map(factors.map((f) => [f.multiplicity, f.coeffs]));
        expect(byMultiplicity.get(1)).toEqual([2, 1]);
        expect(byMultiplicity.get(2)).toEqual([-1, 1]);
    });

    it("reports a square-free polynomial as a single multiplicity-one factor", () => {
        const frames = [...mod.run({ coeffs: [0, -1, 1] })];
        checkFrames(frames, false);
        const factors = (frames[frames.length - 1] as VisualFrame).meta["factors"] as unknown as Factor[];
        expect(factors.length).toBe(1);
        expect(factors[0]?.multiplicity).toBe(1);
        expect(reconstruct(factors)).toEqual([0, -1, 1]);
    });

    it("reconstructs a polynomial with a triple root", () => {
        // (x+1)^3 = x^3 + 3x^2 + 3x + 1
        const frames = [...mod.run({ coeffs: [1, 3, 3, 1] })];
        const factors = (frames[frames.length - 1] as VisualFrame).meta["factors"] as unknown as Factor[];
        expect(reconstruct(factors)).toEqual([1, 3, 3, 1]);
        expect(factors.some((f) => f.multiplicity === 3)).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
