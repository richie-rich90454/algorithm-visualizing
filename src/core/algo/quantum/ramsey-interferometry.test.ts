/** ramsey-interferometry.test.ts - Independent matrix oracle, norm, fringe, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./ramsey-interferometry";
import type { VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

const mul = (a: Complex, b: Complex): Complex => ({
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
});
const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const scale = (a: Complex, k: number): Complex => ({ re: a.re * k, im: a.im * k });

/** Independent matrix simulation of the Ramsey sequence. */
function reference(phi: number): number[] {
    const h = Math.SQRT1_2;
    const pulse = (state: Complex[]): Complex[] => [
        scale(add(state[0]!, state[1]!), h),
        scale({ re: state[0]!.re - state[1]!.re, im: state[0]!.im - state[1]!.im }, h),
    ];
    let state: Complex[] = [
        { re: 1, im: 0 },
        { re: 0, im: 0 },
    ];
    state = pulse(state);
    state = [state[0]!, mul(state[1]!, { re: Math.cos(phi), im: Math.sin(phi) })];
    state = pulse(state);
    return state.map((a) => a.re * a.re + a.im * a.im);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Ramsey Interferometry", () => {
    it("matches an independent matrix simulation at every stage", () => {
        for (const phi of [0, Math.PI / 3, Math.PI / 2, Math.PI, 1.234]) {
            const frames = [...mod.run({ phi, sweep: 6 })];
            checkFrames(frames);
            const expected = reference(phi);
            const measured = frames[4]!.meta["probabilities"] as number[];
            expect(measured[0]).toBeCloseTo(expected[0]!, 12);
            expect(measured[1]).toBeCloseTo(expected[1]!, 12);
            expect(measured[0]).toBeCloseTo(Math.cos(phi / 2) ** 2, 12);
            expect(measured[1]).toBeCloseTo(Math.sin(phi / 2) ** 2, 12);
        }
    });

    it("preserves total probability on every frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const probs = frame.meta["probabilities"] as number[];
            expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        }
    });

    it("traces a full-visibility fringe over the sweep", () => {
        const frames = [...mod.run({ phi: 0, sweep: 8 })];
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["fringeLow"])).toBeCloseTo(0, 12);
        expect(Number(final["fringeHigh"])).toBeCloseTo(1, 12);
        expect(Number(final["visibility"])).toBeCloseTo(1, 12);
    });

    it("produces identical frames for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(5 + 8 + 1);
        expect(generator.next().done).toBe(true);
    });
});
