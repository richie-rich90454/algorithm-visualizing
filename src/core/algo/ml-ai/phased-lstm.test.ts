/**
 * phased-lstm.test.ts - Independent LSTM recurrence, time gate, frames, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./phased-lstm";
import type { VisualFrame } from "@/types";

interface Weights {
    wi: number; ui: number; bi: number;
    wf: number; uf: number; bf: number;
    wo: number; uo: number; bo: number;
    wg: number; ug: number; bg: number;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

function gate(phi: number, rOn: number): number {
    if (phi < rOn / 2) return (2 * phi) / rOn;
    if (phi < rOn) return 2 - (2 * phi) / rOn;
    return 0;
}

/** Independent forward pass of the phased LSTM cell. */
function reference(xs: number[], tau: number, shift: number, rOn: number, w: Weights): number[] {
    const hidden: number[] = [];
    let c = 0;
    let h = 0;
    for (let t = 0; t < xs.length; t += 1) {
        const phi = ((((t - shift) % tau) + tau) % tau) / tau;
        const k = gate(phi, rOn);
        const x = xs[t]!;
        const i = sigmoid(w.wi * x + w.ui * h + w.bi);
        const f = sigmoid(w.wf * x + w.uf * h + w.bf);
        const o = sigmoid(w.wo * x + w.uo * h + w.bo);
        const g = Math.tanh(w.wg * x + w.ug * h + w.bg);
        c = k * (f * c + i * g) + (1 - k) * c;
        h = o * Math.tanh(c);
        hidden.push(h);
    }
    return hidden;
}

function checkFrames(frames: VisualFrame[], steps: number, pseudoLength: number): void {
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(4 * steps);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pseudoLength);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < pseudoLength; line += 1) expect(seen.has(line)).toBe(true);
}

describe("PhasedLSTM", () => {
    it("matches an independent LSTM recurrence on the default input", () => {
        const input = mod.defaultInput as { xs: number[]; tau: number; shift: number; rOn: number; weights: Weights };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.xs.length, mod.pseudocode?.length ?? 0);
        const expected = reference(input.xs, input.tau, input.shift, input.rOn, input.weights);
        const actual = frames[frames.length - 1]?.meta["hidden"] as number[];
        expect(actual.length).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) expect(actual[i]).toBeCloseTo(expected[i]!, 12);
    });

    it("freezes the cell state exactly when the time gate is zero", () => {
        const input = mod.defaultInput as { xs: number[]; tau: number; shift: number; rOn: number; weights: Weights };
        const frames = [...mod.run(input)];
        const cellFrames = frames.filter((frame) => frame.codeLineNumber === 6);
        let previous = 0;
        for (const frame of cellFrames) {
            const k = Number(frame.meta["k"]);
            const c = Number(frame.meta["c"]);
            if (k === 0) expect(c).toBeCloseTo(previous, 12);
            previous = c;
        }
    });

    it("keeps the triangular gate inside the on window", () => {
        const rOn = 0.4;
        expect(gate(0, rOn)).toBeCloseTo(0, 12);
        expect(gate(rOn / 2, rOn)).toBeCloseTo(1, 12);
        expect(gate(rOn, rOn)).toBeCloseTo(0, 12);
        expect(gate(rOn + 0.1, rOn)).toBe(0);
    });

    it("produces identical frames on repeated runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
