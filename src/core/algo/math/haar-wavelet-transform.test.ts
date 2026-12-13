/** Recursive-transform oracle, energy check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./haar-wavelet-transform";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

// Independent oracle: recursive first-half / second-half butterflies.
function refHaar(x: number[]): number[] {
    if (x.length <= 1) return [...x];
    const half = x.length / 2;
    const approx: number[] = [];
    const detail: number[] = [];
    for (let i = 0; i < half; i += 1) {
        const a = x[i] ?? 0;
        const b = x[i + half] ?? 0;
        approx.push((a + b) / Math.SQRT2);
        detail.push((a - b) / Math.SQRT2);
    }
    return [...refHaar(approx), ...detail];
}

// Independent inverse: the same butterflies applied from fine to coarse.
function inverse(coeffs: number[]): number[] {
    const arr = [...coeffs];
    for (let size = 2; size <= arr.length; size *= 2) {
        const half = size / 2;
        for (let i = 0; i < half; i += 1) {
            const a = arr[i] ?? 0;
            const b = arr[i + half] ?? 0;
            arr[i] = (a + b) / Math.SQRT2;
            arr[i + half] = (a - b) / Math.SQRT2;
        }
    }
    return arr;
}

function result(signal: number[]): { coefficients: number[]; finalEnergy: number; frames: VisualFrame[] } {
    const frames = [...mod.run({ signal })];
    const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
    return {
        coefficients: (meta["coefficients"] as number[]) ?? [],
        finalEnergy: Number(meta["finalEnergy"] ?? NaN),
        frames,
    };
}

const SIGNALS: number[][] = [
    [4, 6, 10, 12, 8, 6, 5, 5],
    [1, 1, 1, 1],
    [2, 4],
    [1, 2, 3, 4],
    [0, 0, 0, 0],
    [-1, 2, -3, 4, 5, -6, 7, -8],
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
];

describe("Haar Wavelet Transform", () => {
    it("turns four equal values into [2,0,0,0]", () => {
        const coefficients = result([1, 1, 1, 1]).coefficients;
        [2, 0, 0, 0].forEach((value, index) => expect(coefficients[index]).toBeCloseTo(value, 10));
    });

    for (const signal of SIGNALS) {
        it(`matches the recursive oracle for ${JSON.stringify(signal)}`, () => {
            const expected = refHaar(signal).map((value) => Number(value.toFixed(6)));
            const actual = result(signal).coefficients.map((value) => Number(value.toFixed(6)));
            expect(actual).toEqual(expected);
        });

        it(`preserves energy and inverts for ${JSON.stringify(signal)}`, () => {
            const { coefficients, finalEnergy } = result(signal);
            const energy = signal.reduce((total, value) => total + value * value, 0);
            expect(finalEnergy).toBeCloseTo(energy, 8);
            const recovered = inverse(coefficients);
            recovered.forEach((value, index) => expect(value).toBeCloseTo(signal[index] ?? 0, 8));
        });
    }

    it("truncates a non-power-of-two length to the largest power of two", () => {
        expect(result([1, 2, 3, 4, 5, 6]).coefficients.map((value) => Number(value.toFixed(6)))).toEqual(
            refHaar([1, 2, 3, 4]).map((value) => Number(value.toFixed(6))),
        );
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range for a single value", () => {
        checkFrames([...mod.run({ signal: [7] })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
