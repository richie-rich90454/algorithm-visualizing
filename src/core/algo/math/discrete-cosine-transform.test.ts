/** Direct-formula and inverse-transform oracles, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./discrete-cosine-transform";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Naive DCT-II written independently of the module. */
function directDct(signal: number[]): number[] {
    const n = signal.length;
    const out: number[] = [];
    for (let k = 0; k < n; k += 1) {
        let sum = 0;
        for (let i = 0; i < n; i += 1) sum += signal[i]! * Math.cos((Math.PI * (i + 0.5) * k) / n);
        out.push(sum);
    }
    return out;
}

/** Inverse DCT-II, used to check that the coefficients reconstruct the signal. */
function inverseDct(coefficients: number[]): number[] {
    const n = coefficients.length;
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
        let value = coefficients[0]! / 2;
        for (let k = 1; k < n; k += 1) {
            value += coefficients[k]! * Math.cos((Math.PI * (i + 0.5) * k) / n);
        }
        out.push((2 * value) / n);
    }
    return out;
}

function coefficientsOf(signal: number[]): number[] {
    const frames = [...mod.run({ signal })];
    return (frames[frames.length - 1]?.meta["coefficients"] as number[]) ?? [];
}

describe("Discrete Cosine Transform", () => {
    it("matches the direct definition", () => {
        const cases = [[4, 1, 3, 2, 0, 5, 2, 1], [3, 3, 3, 3], [1], [5, -2, 0, 3]];
        for (const signal of cases) {
            const actual = coefficientsOf(signal);
            const expected = directDct(signal);
            expect(actual.length).toBe(expected.length);
            actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] ?? NaN, 6));
        }
    });

    it("reconstructs the signal through the inverse transform", () => {
        const signal = [4, 1, 3, 2, 0, 5, 2, 1];
        const rebuilt = inverseDct(coefficientsOf(signal));
        rebuilt.forEach((value, index) => expect(value).toBeCloseTo(signal[index] ?? NaN, 6));
    });

    it("puts the whole sum in coefficient zero", () => {
        const signal = [4, 1, 3, 2, 0, 5, 2, 1];
        expect(coefficientsOf(signal)[0]).toBeCloseTo(signal.reduce((sum, value) => sum + value, 0), 6);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
