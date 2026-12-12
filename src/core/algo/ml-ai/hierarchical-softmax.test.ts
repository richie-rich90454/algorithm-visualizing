/**
 * hierarchical-softmax.test.ts - Kraft equality, prefix-free code, path probability product, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./hierarchical-softmax";
import type { VisualFrame } from "@/types";

interface Input {
    frequencies: number[];
    words: string[];
    target: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.every((edge) => edge.directed)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Hierarchical Softmax", () => {
    it("builds a full prefix-free code with Kraft sum one", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const codes = frames[frames.length - 1]!.meta["codes"] as string[];
        expect(codes.length).toBe(input.frequencies.length);
        const kraft = codes.reduce((acc, code) => acc + 2 ** -code.length, 0);
        expect(kraft).toBeCloseTo(1, 12);
        for (let i = 0; i < codes.length; i += 1) {
            for (let j = i + 1; j < codes.length; j += 1) {
                const a = codes[i] ?? "";
                const b = codes[j] ?? "";
                expect(a.startsWith(b)).toBe(false);
                expect(b.startsWith(a)).toBe(false);
            }
        }
    });

    it("gives more frequent words shorter codes", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const codes = frames[frames.length - 1]!.meta["codes"] as string[];
        for (let i = 0; i < input.frequencies.length; i += 1) {
            for (let j = 0; j < input.frequencies.length; j += 1) {
                if ((input.frequencies[i] ?? 0) > (input.frequencies[j] ?? 0)) {
                    expect((codes[i] ?? "").length).toBeLessThanOrEqual((codes[j] ?? "").length);
                }
            }
        }
    });

    it("multiplies the per-edge factors into the reported probability", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const factors = frames
            .filter((frame) => frame.codeLineNumber === 6)
            .map((frame) => Number(frame.meta["factor"]));
        expect(factors.length).toBeGreaterThan(0);
        const product = factors.reduce((acc, factor) => acc * factor, 1);
        const reported = Number(frames[frames.length - 1]!.meta["probability"]);
        expect(product).toBeCloseTo(reported, 12);
        expect(reported).toBeGreaterThan(0);
        expect(reported).toBeLessThan(1);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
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
