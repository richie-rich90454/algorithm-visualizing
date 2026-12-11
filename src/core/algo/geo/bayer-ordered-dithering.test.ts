import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./bayer-ordered-dithering";

function framesOf(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(module.pseudocode!.length);
        covered.add(frame.codeLineNumber!);
        expect(frame.layout).toBe(module.visualType);
        expect(frame.meta).toBeDefined();
    });
    expect([...covered].sort((a, b) => a - b)).toEqual(module.pseudocode!.map((_, i) => i));
}

/** Closed form for the Bayer rank: reverse the bits of interleave(r XOR c, r). */
function referenceBayer(order: number): number[][] {
    const bits = Math.log2(order);
    const reverse = (value: number): number => {
        let result = 0;
        for (let b = 0; b < 2 * bits; b += 1) result = (result << 1) | ((value >> b) & 1);
        return result;
    };
    const interleave = (x: number, y: number): number => {
        let value = 0;
        for (let b = 0; b < bits; b += 1) {
            value |= ((x >> b) & 1) << (2 * b);
            value |= ((y >> b) & 1) << (2 * b + 1);
        }
        return value;
    };
    return Array.from({ length: order }, (_, r) =>
        Array.from({ length: order }, (_, c) => reverse(interleave(r ^ c, r))),
    );
}

describe("Bayer Ordered Dithering", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("matches the closed-form Bayer matrix", () => {
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const thresholds = last.meta.thresholds as number[][];
        const order = thresholds.length;
        expect(order).toBe(8);
        const reference = referenceBayer(order);
        for (let r = 0; r < order; r += 1) {
            for (let c = 0; c < order; c += 1) {
                const expected = ((reference[r]![c]! + 0.5) / (order * order)) * 255;
                expect(thresholds[r]![c]).toBeCloseTo(expected, 9);
            }
        }
    });

    it("quantizes every pixel against its threshold", () => {
        const { image } = module.defaultInput as { image: number[][] };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const thresholds = last.meta.thresholds as number[][];
        for (const entity of last.entities) {
            const r = entity.metadata.row as number;
            const c = entity.metadata.col as number;
            const expected = image[r]![c]! > thresholds[r]![c]! ? 1 : 0;
            expect(entity.metadata.output).toBe(expected);
        }
    });

    it("preserves the average tone and is deterministic", () => {
        const { image } = module.defaultInput as { image: number[][] };
        const frames = framesOf(module.defaultInput);
        const last = frames[frames.length - 1]!;
        const inMean = image.flat().reduce((sum, v) => sum + v, 0) / (image.length * image[0]!.length);
        const outValues = last.entities.map((e) => (e.metadata.output as number) * 255);
        const outMean = outValues.reduce((sum, v) => sum + v, 0) / outValues.length;
        expect(Math.abs(inMean - outMean)).toBeLessThan(12);
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
