/**
 * w-state-preparation.test.ts - Exact amplitude oracle, norm preservation,
 * support check, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./w-state-preparation";
import type { VisualFrame } from "@/types";

function popcount(value: number): number {
    let count = 0;
    let rest = value;
    while (rest > 0) {
        count += rest & 1;
        rest >>= 1;
    }
    return count;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const size = 2 ** n;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(size);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const amplitudes = frame.meta["amplitudes"] as number[];
        const norm = amplitudes.reduce((sum, amplitude) => sum + amplitude * amplitude, 0);
        expect(norm).toBeCloseTo(1, 12);
        expect(frame.meta["n"]).toBe(n);
    });
}

describe("W-state preparation", () => {
    it("has amplitude 1 over sqrt(n) on every single-excitation state", () => {
        for (let n = 2; n <= 4; n += 1) {
            const frames = [...mod.run({ qubits: n })];
            checkFrames(frames, n);
            const final = frames[frames.length - 1]!.meta;
            const amplitudes = final["amplitudes"] as number[];
            const expected = 1 / Math.sqrt(n);
            for (let index = 0; index < 2 ** n; index += 1) {
                if (popcount(index) === 1) {
                    expect(amplitudes[index]).toBeCloseTo(expected, 12);
                } else {
                    expect(amplitudes[index]).toBeCloseTo(0, 12);
                }
            }
            expect(final["support"]).toBe(n);
            expect(final["singleExcitation"]).toBe(true);
        }
    });

    it("emits four frames per rotation plus an initial and two final frames", () => {
        for (let n = 2; n <= 4; n += 1) {
            expect([...mod.run({ qubits: n })]).toHaveLength(4 * n + 3);
        }
    });

    it("only activates basis states whose control bits are zero", () => {
        const frames = [...mod.run({ qubits: 4 })];
        for (const frame of frames) {
            if (frame.meta["phase"] !== "apply") continue;
            const target = Number(frame.meta["target"]);
            for (const entity of frame.entities) {
                if (entity.state !== "comparing") continue;
                const index = Number(entity.metadata["index"]);
                const bit = 1 << (4 - 1 - target);
                const highMask = (2 ** 4 - 1) ^ ((1 << (4 - target)) - 1);
                expect(index & bit).toBe(0);
                expect(index & highMask).toBe(0);
            }
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(19);
        expect(generator.next().done).toBe(true);
    });
});
