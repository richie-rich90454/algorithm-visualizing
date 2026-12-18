/**
 * fft-cooley-tukey.test.ts – Minimum viable test for FFT.
 */

import { describe, expect, it } from "vitest";
import fftCooleyTukey from "./fft-cooley-tukey";

describe("FftCooleyTukey", () => {
    it("yields at least one frame", () => {
        const generator = fftCooleyTukey.run(fftCooleyTukey.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches the magnitude of a naive DFT", () => {
        const values = [1, 2, 3, 4];
        const naive = (k: number): number => {
            let re = 0;
            let im = 0;
            for (let j = 0; j < values.length; j += 1) {
                const angle = (-2 * Math.PI * k * j) / values.length;
                re += (values[j] ?? 0) * Math.cos(angle);
                im += (values[j] ?? 0) * Math.sin(angle);
            }
            return Math.hypot(re, im);
        };
        const frames = [...fftCooleyTukey.run({ values })];
        const magnitudes = frames.at(-1)?.entities.map((entity) => Number(entity.value)) ?? [];
        expect(magnitudes).toHaveLength(values.length);
        magnitudes.forEach((magnitude, k) => expect(magnitude).toBeCloseTo(naive(k), 6));
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = fftCooleyTukey.run(fftCooleyTukey.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
