/**
 * dpcm.test.ts - Independent encoder/decoder oracle, quantization-error
 * bound, edge cases, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dpcm";
import type { VisualFrame } from "@/types";

interface Input {
    signal: number[];
    step: number;
}

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent decode-side reconstruction: the decoder never sees the signal. */
function oracle({ signal, step }: Input): { codes: number[]; reconstructed: number[]; errors: number[] } {
    let prediction = signal[0] as number;
    let reconstruction = prediction;
    const codes: number[] = [];
    const reconstructed: number[] = [reconstruction];
    const errors: number[] = [0];
    for (let i = 1; i < signal.length; i += 1) {
        const code = Math.round(((signal[i] as number) - prediction) / step);
        codes.push(code);
        reconstruction = prediction + code * step;
        reconstructed.push(reconstruction);
        errors.push((signal[i] as number) - reconstruction);
        prediction = reconstruction;
    }
    return { codes, reconstructed, errors };
}

describe("Differential pulse code modulation", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent decoder oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["codes"]).toEqual(expected.codes);
        const reconstructed = last.meta["reconstructed"] as number[];
        expected.reconstructed.forEach((value, index) => expect(reconstructed[index]).toBeCloseTo(value, 5));
    });

    it("keeps every quantization error within half a step", () => {
        const last = collect().at(-1)!;
        const errors = last.meta["errors"] as number[];
        for (const error of errors) expect(Math.abs(error)).toBeLessThanOrEqual(input.step / 2 + 1e-9);
    });

    it("encodes a constant signal with zero codes and no error", () => {
        const last = collect({ signal: [5, 5, 5, 5], step: 2 }).at(-1)!;
        expect(last.meta["codes"]).toEqual([0, 0, 0]);
        expect(last.meta["mse"]).toBe(0);
        expect(last.meta["reconstructed"]).toEqual([5, 5, 5, 5]);
    });

    it("collapses to a constant reconstruction when the step exceeds the range", () => {
        const last = collect({ signal: [0, 1, 2, 3], step: 100 }).at(-1)!;
        expect(last.meta["codes"]).toEqual([0, 0, 0]);
        expect(last.meta["reconstructed"]).toEqual([0, 0, 0, 0]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.signal.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
