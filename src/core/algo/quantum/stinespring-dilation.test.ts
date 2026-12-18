/**
 * stinespring-dilation.test.ts - Direct Kraus oracle, unitarity of the dilated
 * operator, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./stinespring-dilation";
import type { VisualFrame } from "@/types";

interface DilationInput {
    gamma: number;
    state: [number, number];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent Kraus action for amplitude damping. */
function oracle(gamma: number, state: [number, number]): number[] {
    const norm = Math.hypot(state[0], state[1]) || 1;
    const a = state[0] / norm;
    const b = state[1] / norm;
    const root = Math.sqrt(1 - gamma);
    const rootG = Math.sqrt(gamma);
    const k0 = [a, b * root];
    const k1 = [b * rootG, 0];
    return [
        k0[0]! * k0[0]! + k1[0]! * k1[0]!,
        k0[1]! * k0[1]! + k1[1]! * k1[1]!,
        k0[0]! * k0[1]! + k1[0]! * k1[1]!,
    ];
}

describe("StinespringDilation", () => {
    it("reduces back to the direct channel action", () => {
        const input = mod.defaultInput as DilationInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        const reduced = meta["reduced"] as number[];
        const expected = oracle(input.gamma, input.state);
        reduced.forEach((value, index) => {
            expect(value).toBeCloseTo(expected[index] ?? 0, 9);
        });
        expect(meta["error"] as number).toBeLessThan(1e-9);
    });

    it("builds a unitary dilation matrix", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
        const unitary = meta["unitary"] as number[];
        for (let i = 0; i < 4; i += 1) {
            for (let j = 0; j < 4; j += 1) {
                let dot = 0;
                for (let k = 0; k < 4; k += 1)
                    dot += (unitary[k * 4 + i] ?? 0) * (unitary[k * 4 + j] ?? 0);
                expect(dot).toBeCloseTo(i === j ? 1 : 0, 9);
            }
        }
    });

    it("still matches the oracle at the channel extremes", () => {
        for (const gamma of [0, 1]) {
            const frames = [...mod.run({ gamma, state: [0.6, 0.8] })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
            const reduced = meta["reduced"] as number[];
            const expected = oracle(gamma, [0.6, 0.8]);
            reduced.forEach((value, index) => {
                expect(value).toBeCloseTo(expected[index] ?? 0, 9);
            });
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
