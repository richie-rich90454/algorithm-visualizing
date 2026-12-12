/**
 * budan-fourier-root-count.test.ts - Sampling oracle, parity, frame shape, determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./budan-fourier-root-count";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function polyValue(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) value = value * x + (coefficients[i] ?? 0);
    return value;
}

/** Independent oracle: count sign changes of P on a fine sample of (a, b]. */
function sampledRootCount(coefficients: number[], a: number, b: number): number {
    const steps = 40000;
    let lastSign = Math.sign(polyValue(coefficients, a + 1e-9));
    let count = 0;
    for (let i = 1; i <= steps; i += 1) {
        const sign = Math.sign(polyValue(coefficients, a + ((b - a) * i) / steps));
        if (sign !== 0) {
            if (lastSign !== 0 && sign !== lastSign) count += 1;
            lastSign = sign;
        }
    }
    return count;
}

describe("BudanFourierRootCount", () => {
    it("bounds the sampled root count with the same parity", () => {
        const samples = [
            { coefficients: [4, 0, -5, 0, 1], a: 0, b: 3 },
            { coefficients: [-6, 11, -6, 1], a: 0, b: 4 },
            { coefficients: [1, 0, 1], a: -2, b: 2 },
            { coefficients: [-2, 1, 2, -1], a: -1.5, b: 0.5 },
        ];
        for (const sample of samples) {
            const frames = collect(mod.run(sample));
            const meta = frames.at(-1)?.meta ?? {};
            const bound = Number(meta["bound"]);
            const actual = sampledRootCount(sample.coefficients, sample.a, sample.b);
            expect(bound, JSON.stringify(sample)).toBeGreaterThanOrEqual(actual);
            expect((bound - actual) % 2, JSON.stringify(sample)).toBe(0);
        }
    });

    it("is tight on the default polynomial", () => {
        const frames = collect(mod.run(mod.defaultInput));
        expect(frames.at(-1)?.meta["bound"]).toBe(2);
    });

    it("produces well-formed frames using every pseudocode line", () => {
        const frames = collect(mod.run(mod.defaultInput));
        const lineCount = mod.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        const first = collect(generator);
        expect(generator.next().done).toBe(true);
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
