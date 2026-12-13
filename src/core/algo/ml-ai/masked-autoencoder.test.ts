/**
 * masked-autoencoder.test.ts - Independent decoder recurrence, frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./masked-autoencoder";
import type { VisualFrame } from "@/types";

interface Input {
    grid: number[];
    maskRatio: number;
    steps: number;
    lr: number;
    seed: number;
}

function reference(input: Input, mask: number[], w0: number, b0: number) {
    const masked = new Set(mask);
    const visible = input.grid.map((_v, i) => i).filter((i) => !masked.has(i));
    const z = visible.reduce((sum, i) => sum + Math.tanh(input.grid[i] ?? 0), 0) / visible.length;
    let w = w0;
    let b = b0;
    const losses: number[] = [];
    for (let s = 0; s < input.steps; s += 1) {
        const residuals = mask.map((i) => w * z + b - (input.grid[i] ?? 0));
        losses.push(residuals.reduce((sum, r) => sum + r * r, 0) / mask.length);
        const dw = residuals.reduce((sum, r) => sum + (2 * r * z) / mask.length, 0);
        const db = residuals.reduce((sum, r) => sum + (2 * r) / mask.length, 0);
        w -= input.lr * dw;
        b -= input.lr * db;
    }
    return { z, w, b, loss: losses[losses.length - 1] ?? 0, losses };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Masked Autoencoder", () => {
    it("reproduces the decoder recurrence from the reported mask", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const mask = frames.find((frame) => frame.codeLineNumber === 1)?.meta["mask"] as number[];
        expect(new Set(mask).size).toBe(mask.length);
        expect(mask.length).toBe(Math.round(input.maskRatio * input.grid.length));
        const first = frames[0]?.meta;
        const ref = reference(input, mask, Number(first?.["w"]), Number(first?.["b"]));
        const zFrame = frames.find((frame) => frame.codeLineNumber === 4);
        expect(Number(zFrame?.meta["z"])).toBeCloseTo(ref.z, 12);
        const lossFrames = frames.filter((frame) => frame.codeLineNumber === 6);
        lossFrames.forEach((frame, s) => {
            expect(Number(frame.meta["loss"])).toBeCloseTo(ref.losses[s] ?? 0, 10);
        });
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["w"])).toBeCloseTo(ref.w, 10);
        expect(Number(final?.["b"])).toBeCloseTo(ref.b, 10);
        expect(Number(final?.["loss"])).toBeCloseTo(ref.loss, 10);
    });

    it("lowers the loss over the run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames.filter((frame) => frame.codeLineNumber === 6).map((frame) => Number(frame.meta["loss"]));
        expect(losses[losses.length - 1] ?? Infinity).toBeLessThan(losses[0] ?? 0);
    });

    it("uses the requested seed for the mask", () => {
        const a = [...mod.run({ ...(mod.defaultInput as Input), seed: 3 })].find((frame) => frame.codeLineNumber === 1)?.meta["mask"];
        const b = [...mod.run({ ...(mod.defaultInput as Input), seed: 4 })].find((frame) => frame.codeLineNumber === 1)?.meta["mask"];
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});
