/**
 * neural-process.test.ts - independent forward-pass oracle, positive scale,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./neural-process";
import type { VisualFrame } from "@/types";

interface Input {
    context: [number, number][];
    targets: number[];
    encoder: number[][];
    encoderBias: number[];
    decoder: number[][];
    decoderBias: number[];
    meanWeights: number[];
    meanBias: number;
    sigmaWeights: number[];
    sigmaBias: number;
}

function oracle(input: Input): { representation: number[]; predictions: Array<{ x: number; mean: number; sigma: number }> } {
    const encoded = input.context.map(([x, y]) => {
        const h0 = Math.tanh((input.encoder[0]?.[0] ?? 0) * x + (input.encoder[0]?.[1] ?? 0) * y + (input.encoderBias[0] ?? 0));
        const h1 = Math.tanh((input.encoder[1]?.[0] ?? 0) * x + (input.encoder[1]?.[1] ?? 0) * y + (input.encoderBias[1] ?? 0));
        return [h0, h1];
    });
    const representation = [0, 1].map((dim) => encoded.reduce((sum, h) => sum + (h[dim] ?? 0), 0) / Math.max(1, encoded.length));
    const predictions = input.targets.map((x) => {
        const d0 = Math.tanh((input.decoder[0]?.[0] ?? 0) * (representation[0] ?? 0) + (input.decoder[0]?.[1] ?? 0) * (representation[1] ?? 0) + (input.decoder[0]?.[2] ?? 0) * x + (input.decoderBias[0] ?? 0));
        const d1 = Math.tanh((input.decoder[1]?.[0] ?? 0) * (representation[0] ?? 0) + (input.decoder[1]?.[1] ?? 0) * (representation[1] ?? 0) + (input.decoder[1]?.[2] ?? 0) * x + (input.decoderBias[1] ?? 0));
        const mean = (input.meanWeights[0] ?? 0) * d0 + (input.meanWeights[1] ?? 0) * d1 + input.meanBias;
        const raw = (input.sigmaWeights[0] ?? 0) * d0 + (input.sigmaWeights[1] ?? 0) * d1 + input.sigmaBias;
        const sigma = (raw > 30 ? raw : Math.log(1 + Math.exp(raw))) + 0.05;
        return { x, mean, sigma };
    });
    return { representation, predictions };
}

function checkFrames(frames: VisualFrame[], contextCount: number, targetCount: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeLessThanOrEqual(contextCount + 1 + targetCount);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    expect(frames.at(-1)?.entities.length).toBe(contextCount + 1 + targetCount);
}

describe("Conditional Neural Process", () => {
    it("matches an independent forward-pass oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.context.length, input.targets.length);
        const expected = oracle(input);
        const final = frames.at(-1)?.meta;
        const representation = final?.["representation"] as number[];
        representation.forEach((value, dim) => expect(value).toBeCloseTo(expected.representation[dim] ?? 0, 9));
        const predictions = final?.["predictions"] as Array<{ x: number; mean: number; sigma: number }>;
        predictions.forEach((prediction, index) => {
            expect(prediction.x).toBeCloseTo(expected.predictions[index]?.x ?? 0, 9);
            expect(prediction.mean).toBeCloseTo(expected.predictions[index]?.mean ?? 0, 9);
            expect(prediction.sigma).toBeCloseTo(expected.predictions[index]?.sigma ?? 0, 9);
        });
    });

    it("always reports a positive standard deviation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const predictions = frames.at(-1)?.meta["predictions"] as Array<{ sigma: number }>;
        predictions.forEach((prediction) => expect(prediction.sigma).toBeGreaterThan(0));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
