/**
 * real-cepstrum.test.ts
 * The cepstrum is checked against an independently written transform pair and
 * against the known echo delay of the default signal. Frame shape,
 * determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./real-cepstrum";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(signal: number[]): number[] {
    const n = signal.length;
    const logMagnitude: number[] = [];
    for (let k = 0; k < n; k += 1) {
        let re = 0;
        let im = 0;
        for (let t = 0; t < n; t += 1) {
            const sample = signal[t] as number;
            re += sample * Math.cos((-2 * Math.PI * k * t) / n);
            im += sample * Math.sin((-2 * Math.PI * k * t) / n);
        }
        logMagnitude.push(Math.log(Math.max(Math.hypot(re, im), 1e-12)));
    }
    const out: number[] = [];
    for (let t = 0; t < n; t += 1) {
        let sum = 0;
        for (let k = 0; k < n; k += 1) {
            sum += (logMagnitude[k] as number) * Math.cos((2 * Math.PI * k * t) / n);
        }
        out.push(sum / n);
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Real Cepstrum", () => {
    for (const signal of [
        [1, 0, 0, 0, 0.5, 0, 0, 0],
        [1, 2, 3, 4],
        [0.25, -0.5, 0.75, 0.1, -0.2, 0.3, 0.4, -0.1],
    ]) {
        it(`matches the reference transform for ${signal.length} samples`, () => {
            const list = frames({ signal });
            const final = list[list.length - 1]?.meta;
            const expected = reference(signal);
            const actual = final?.["cepstrum"] as number[];
            expect(actual.length).toBe(expected.length);
            actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] as number, 10));
        });
    }

    it("recovers the echo delay of the default signal", () => {
        const list = frames(mod.defaultInput);
        expect(list[list.length - 1]?.meta["peakQuefrency"]).toBe(4);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { signal: "x" }, { signal: [] }, { signal: [1, NaN, 2] }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
