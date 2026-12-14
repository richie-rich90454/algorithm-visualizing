/**
 * delta-sigma-modulation.test.ts - Independent modulator oracle, error bound,
 * averaging property, frame shape, pseudocode coverage, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./delta-sigma-modulation";

interface Input {
    signal: number[];
    step: number;
}

/** Independent reimplementation of the error-feedback quantizer. */
function oracle({ signal, step }: Input): {
    codes: number[];
    outputs: number[];
    residuals: number[];
} {
    let error = 0;
    const codes: number[] = [];
    const outputs: number[] = [];
    const residuals: number[] = [];
    for (const sample of signal) {
        error += sample;
        const code = Math.round(error / step);
        const output = code * step;
        error -= output;
        codes.push(code);
        outputs.push(output);
        residuals.push(error);
    }
    return { codes, outputs, residuals };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Delta-sigma modulation", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent modulator oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["codes"]).toEqual(expected.codes);
        expect(last.meta["outputs"]).toEqual(expected.outputs);
        (last.meta["residuals"] as number[]).forEach((value, index) =>
            expect(value).toBeCloseTo(expected.residuals[index]!, 5),
        );
    });

    it("keeps every residual within half a step", () => {
        const last = collect().at(-1)!;
        for (const residual of last.meta["residuals"] as number[]) {
            expect(Math.abs(residual)).toBeLessThanOrEqual(input.step / 2 + 1e-9);
        }
    });

    it("tracks a constant input on average", () => {
        const last = collect({ signal: [5, 5, 5, 5], step: 2 }).at(-1)!;
        expect(last.meta["meanOutput"]).toBe(5);
        expect(last.meta["meanInput"]).toBe(5);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.signal.length);
            expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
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
