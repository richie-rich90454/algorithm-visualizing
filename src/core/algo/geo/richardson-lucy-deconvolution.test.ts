/**
 * richardson-lucy-deconvolution.test.ts – independent reference implementation,
 * delta point-spread function, non-negativity, frame shape, termination and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./richardson-lucy-deconvolution";
import type { VisualFrame } from "@/types";

function at(image: number[][], r: number, c: number): number {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return image[Math.min(rows - 1, Math.max(0, r))]?.[Math.min(cols - 1, Math.max(0, c))] ?? 0;
}

function convolve(input: number[][], psf: number[][], flip: boolean): number[][] {
    const rows = input.length;
    const cols = input[0]?.length ?? 0;
    const size = psf.length;
    const half = Math.floor(size / 2);
    return input.map((row, r) =>
        row.map((_, c) => {
            let sum = 0;
            for (let kr = 0; kr < size; kr += 1) {
                for (let kc = 0; kc < size; kc += 1) {
                    const k = flip ? (psf[size - 1 - kr]?.[size - 1 - kc] ?? 0) : (psf[kr]?.[kc] ?? 0);
                    sum += k * at(input, r + kr - half, c + kc - half);
                }
            }
            return sum;
        }),
    );
}

function reference(observed: number[][], psf: number[][], iterations: number): number[][] {
    let estimate = observed.map((row) => row.slice());
    for (let iter = 0; iter < iterations; iter += 1) {
        const blurred = convolve(estimate, psf, true);
        const ratio = observed.map((row, r) => row.map((value, c) => value / Math.max(blurred[r]?.[c] ?? 0, 1e-6)));
        const correction = convolve(ratio, psf, false);
        estimate = estimate.map((row, r) => row.map((value, c) => Math.max(0, value * (correction[r]?.[c] ?? 1))));
    }
    return estimate;
}

function finalValues(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const out = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        out[Number(entity.metadata["row"])]![Number(entity.metadata["col"])] = Number(
            entity.metadata["value"],
        );
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
    });
}

describe("RichardsonLucyDeconvolution", () => {
    it("matches an independent reference implementation", () => {
        const input = mod.defaultInput as { image: number[][]; psf: number[][]; iterations: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(input.image, input.psf, input.iterations);
        const actual = finalValues(frames);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] as number, 4);
            }
        }
    });

    it("leaves the image untouched for a delta point-spread function", () => {
        const input = mod.defaultInput as { image: number[][] };
        const delta = [
            [0, 0, 0],
            [0, 1, 0],
            [0, 0, 0],
        ];
        const frames = [...mod.run({ image: input.image, psf: delta, iterations: 4 })];
        const actual = finalValues(frames);
        for (let r = 0; r < input.image.length; r += 1) {
            for (let c = 0; c < (input.image[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(input.image[r]?.[c] as number, 6);
            }
        }
    });

    it("keeps every value finite and non-negative", () => {
        for (const row of finalValues([...mod.run(mod.defaultInput)])) {
            for (const value of row) {
                expect(Number.isFinite(value)).toBe(true);
                expect(value).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalValues(first)).toEqual(finalValues(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
