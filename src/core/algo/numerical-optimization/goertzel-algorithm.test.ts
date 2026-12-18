/**
 * goertzel-algorithm.test.ts - Naive DFT oracle for every bin, tone response,
 * frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./goertzel-algorithm";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(n);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Independent oracle: direct complex DFT for one bin. */
function naive(samples: number[], k: number): { real: number; imaginary: number; power: number } {
    const n = samples.length;
    const angle = (2 * Math.PI * k) / n;
    let real = 0;
    let imaginary = 0;
    samples.forEach((sample, index) => {
        real += sample * Math.cos(angle * index);
        imaginary -= sample * Math.sin(angle * index);
    });
    return { real, imaginary, power: real * real + imaginary * imaginary };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("GoertzelAlgorithm", () => {
    it("matches the naive DFT for every bin on several signals", () => {
        const signals = [
            [1, 2, 3, 4, 3, 2, 1, 0],
            [1, 0, -1, 0, 1, 0, -1, 0],
            [0.5, -0.25, 1.5, 2, -3, 0.75],
            [5, 5, 5, 5],
        ];
        for (const samples of signals) {
            const frames = [...mod.run({ samples, k: 0 })];
            checkFrames(frames, samples.length);
            for (let k = 0; k < samples.length; k += 1) {
                const meta = finalMeta([...mod.run({ samples, k })]);
                const expected = naive(samples, k);
                expect(meta["real"]).toBeCloseTo(expected.real, 6);
                expect(meta["imaginary"]).toBeCloseTo(expected.imaginary, 6);
                expect(meta["power"]).toBeCloseTo(expected.power, 6);
            }
        }
    });

    it("peaks at the bin matching a pure tone", () => {
        const n = 16;
        const toneBin = 3;
        const samples = Array.from({ length: n }, (_, index) =>
            Math.cos((2 * Math.PI * toneBin * index) / n),
        );
        const powers = Array.from({ length: n }, (_, k) =>
            Number(finalMeta([...mod.run({ samples, k })])["power"]),
        );
        const best = powers.indexOf(Math.max(...powers));
        expect(best).toBe(toneBin);
        for (let k = 0; k < n; k += 1) {
            if (k !== toneBin && k !== n - toneBin) expect(powers[k]).toBeLessThan(1e-6);
        }
        expect(powers[toneBin]).toBeCloseTo(64, 6);
    });

    it("returns zero power for the zero signal", () => {
        const meta = finalMeta([...mod.run({ samples: [0, 0, 0, 0], k: 2 })]);
        expect(meta["power"]).toBeCloseTo(0, 9);
    });

    it("is deterministic across repeated runs", () => {
        const input = { samples: [1, -2, 3, -4, 5], k: 2 };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
