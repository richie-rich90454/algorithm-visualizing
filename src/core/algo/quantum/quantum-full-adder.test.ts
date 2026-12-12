/** quantum-full-adder.test.ts - Truth table, basis mapping, superposition oracle. */

import { describe, expect, it } from "vitest";
import mod, { fullAdder } from "./quantum-full-adder";
import type { VisualFrame } from "@/types";

const QUBITS = 6;
const SIZE = 1 << QUBITS;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(SIZE);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const amplitudes = frame.meta["amplitudes"] as number[];
        expect(amplitudes.length).toBe(SIZE);
        const norm = amplitudes.reduce((total, value) => total + value * value, 0);
        expect(norm).toBeCloseTo(1, 12);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Quantum full adder", () => {
    it("matches the classical truth table for all eight inputs", () => {
        for (let index = 0; index < 8; index += 1) {
            const a = index & 1;
            const b = (index >> 1) & 1;
            const cin = (index >> 2) & 1;
            const total = a + b + cin;
            expect(fullAdder(a, b, cin)).toEqual({ sum: total & 1, cout: total >> 1 });
        }
    });

    it("maps every basis input to the expected basis output", () => {
        for (let index = 0; index < 8; index += 1) {
            const a = index & 1;
            const b = (index >> 1) & 1;
            const cin = (index >> 2) & 1;
            const { sum, cout } = fullAdder(a, b, cin);
            const frames = [...mod.run({ superpose: false, a, b, cin })];
            checkFrames(frames);
            const amplitudes = frames[frames.length - 1]!.meta["amplitudes"] as number[];
            const expected = a | (b << 1) | (cin << 2) | (cout << 4) | (sum << 5);
            amplitudes.forEach((value, stateIndex) => {
                expect(value).toBeCloseTo(stateIndex === expected ? 1 : 0, 12);
            });
        }
    });

    it("computes all inputs at once from a two-qubit superposition", () => {
        const frames = [...mod.run({ superpose: true })];
        checkFrames(frames);
        const amplitudes = frames[frames.length - 1]!.meta["amplitudes"] as number[];
        const expected = new Array<number>(SIZE).fill(0);
        for (let a = 0; a < 2; a += 1) {
            for (let b = 0; b < 2; b += 1) {
                const { sum, cout } = fullAdder(a, b, 0);
                expected[a | (b << 1) | (cout << 4) | (sum << 5)] = 0.5;
            }
        }
        amplitudes.forEach((value, index) => {
            expect(value).toBeCloseTo(expected[index]!, 12);
        });
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
