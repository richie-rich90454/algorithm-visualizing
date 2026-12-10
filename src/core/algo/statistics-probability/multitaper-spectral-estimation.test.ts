/**
 * multitaper-spectral-estimation.test.ts - Independent DFT oracle, Parseval
 * identity, peak location, taper normalization, frame shape, coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { sineTapers } from "./multitaper-spectral-estimation";
import type { VisualFrame } from "@/types";

const N = 64;
const signal = Array.from({ length: N }, (_, t) => Math.sin((2 * Math.PI * 8 * t) / N) + 0.3 * Math.cos((2 * Math.PI * 20 * t) / N));

function dftPower(sequence: number[], bin: number): number {
    let real = 0;
    let imaginary = 0;
    sequence.forEach((value, t) => {
        const angle = (2 * Math.PI * bin * t) / sequence.length;
        real += value * Math.cos(angle);
        imaginary -= value * Math.sin(angle);
    });
    return real * real + imaginary * imaginary;
}

function checkFrames(frames: VisualFrame[], bins: number): void {
    expect(frames.length).toBe(6 + 2 * 4 + Math.floor(N / 2));
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(bins);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(seen.has(line)).toBe(true);
}

describe("Multitaper Spectral Estimation", () => {
    it("gives every sine taper unit energy", () => {
        const tapers = sineTapers(N, 4);
        expect(tapers.length).toBe(4);
        for (const taper of tapers) {
            expect(taper.reduce((sum, w) => sum + w * w, 0)).toBeCloseTo(1, 12);
        }
        for (let i = 0; i < 4; i += 1) {
            for (let j = i + 1; j < 4; j += 1) {
                expect(tapers[i]!.reduce((sum, w, t) => sum + w * tapers[j]![t]!, 0)).toBeCloseTo(0, 12);
            }
        }
    });

    it("matches an independent tapered-DFT computation and Parseval", () => {
        const frames = [...mod.run({ signal, tapers: 4, samplingRate: 1 })];
        const bins = Math.floor(N / 2) + 1;
        checkFrames(frames, bins);
        const meta = frames.at(-1)!.meta;
        const tapers = sineTapers(N, 4);
        const expected = new Array<number>(bins).fill(0);
        for (const taper of tapers) {
            const tapered = signal.map((value, t) => value * taper[t]!);
            for (let bin = 0; bin < bins; bin += 1) expected[bin]! += dftPower(tapered, bin) / 4;
        }
        const spectrum = meta["spectrum"] as number[];
        expected.forEach((value, bin) => {
            const weight = bin === 0 || bin === N / 2 ? 1 : 2;
            expect(spectrum[bin]).toBeCloseTo(weight * value, 10);
        });
        const oneSidedSum = spectrum.reduce((sum, value) => sum + value, 0);
        const taperEnergy = tapers.reduce((sum, taper) => sum + taperedEnergy(taper), 0) / 4;
        expect(oneSidedSum).toBeCloseTo(N * taperEnergy, 8);
        const periodogram = meta["periodogram"] as number[];
        for (let bin = 0; bin < bins; bin += 1) expect(periodogram[bin]).toBeCloseTo(dftPower(signal, bin), 10);
    });

    it("locates the dominant sinusoid at bin 8", () => {
        const frames = [...mod.run({ signal, tapers: 4, samplingRate: 1 })];
        const meta = frames.at(-1)!.meta;
        expect(meta["peakBin"]).toBe(8);
        expect(Number(meta["peakFrequency"])).toBeCloseTo(8 / N, 12);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(first));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});

function taperedEnergy(taper: number[]): number {
    return taper.reduce((sum, w, t) => sum + (w * signal[t]!) ** 2, 0);
}
