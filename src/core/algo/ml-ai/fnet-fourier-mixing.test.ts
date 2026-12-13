/**
 * fnet-fourier-mixing.test.ts - Independent forward pass oracle and spectrum symmetry.
 */

import { describe, expect, it } from "vitest";
import mod from "./fnet-fourier-mixing";
import type { VisualFrame } from "@/types";

const EPS = 1e-5;

function relu(x: number): number {
    return Math.max(0, x);
}

/** Independent recomputation of the FNet block sequence. */
function reference(tokens: number[], layers: number): number[][] {
    const n = tokens.length;
    let x = [...tokens];
    const outputs: number[][] = [];
    for (let layer = 0; layer < layers; layer += 1) {
        const mixed = x.map((value, k) => {
            let re = 0;
            for (let j = 0; j < n; j += 1) {
                re += (x[j] ?? 0) * Math.cos((2 * Math.PI * j * k) / n);
            }
            return value + re;
        });
        const mean = mixed.reduce((a, b) => a + b, 0) / n;
        const variance = mixed.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
        const std = Math.sqrt(variance + EPS);
        const normalized = mixed.map((value) => (value - mean) / std);
        const ffn = normalized.map((u) => 0.7 * relu(1.2 * u - 0.3) + 0.6 * relu(-0.8 * u + 0.2) + 0.05);
        x = mixed.map((value, i) => value + (ffn[i] ?? 0));
        outputs.push([...x]);
    }
    return outputs;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("FNet Fourier Token Mixing", () => {
    it("matches the independent forward pass layer by layer", () => {
        for (const input of [
            mod.defaultInput as { tokens: number[]; layers: number },
            { tokens: [1, 0, -1, 2, 0.5], layers: 3 },
            { tokens: [0.2, 0.4], layers: 1 },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const expected = reference(input.tokens, input.layers);
            const layerFrames = frames.filter((frame) => frame.codeLineNumber === 5);
            layerFrames.forEach((frame, layer) => {
                const values = frame.meta["values"] as number[];
                values.forEach((value, i) => {
                    expect(value).toBeCloseTo(expected[layer]?.[i] ?? 0, 10);
                });
            });
            const final = frames[frames.length - 1]?.meta["values"] as number[];
            final.forEach((value, i) => {
                expect(value).toBeCloseTo(expected[expected.length - 1]?.[i] ?? 0, 10);
            });
        }
    });

    it("produces a conjugate-symmetric real spectrum", () => {
        const input = mod.defaultInput as { tokens: number[]; layers: number };
        const n = input.tokens.length;
        const frames = [...mod.run(input)];
        const lastFrequency = frames.filter((frame) => frame.codeLineNumber === 1 && Number(frame.meta["k"]) === n - 1);
        for (const frame of lastFrequency) {
            const real = frame.meta["real"] as number[];
            for (let k = 0; k < n; k += 1) {
                expect(real[k]).toBeCloseTo(real[(n - k) % n] ?? 0, 10);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});
