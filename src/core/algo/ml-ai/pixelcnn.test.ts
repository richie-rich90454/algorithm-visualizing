/**
 * pixelcnn.test.ts - Exhaustive normalization over all 3x3 images, causality,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./pixelcnn";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

interface Model {
    weights: Matrix;
    mask: Matrix;
    bias: number;
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

/** Independent masked convolution used by the oracle. */
function conditionalAt(image: Matrix, row: number, col: number, model: Model): number {
    let sum = model.bias;
    for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
            const rr = row + dr;
            const cc = col + dc;
            if (rr < 0 || rr >= 3 || cc < 0 || cc >= 3) {
                continue;
            }
            if ((model.mask[dr + 1]?.[dc + 1] ?? 0) !== 1) {
                continue;
            }
            sum += (model.weights[dr + 1]?.[dc + 1] ?? 0) * (image[rr]?.[cc] ?? 0);
        }
    }
    return sigmoid(sum);
}

function conditionals(image: Matrix, model: Model): number[] {
    const out: number[] = [];
    for (let index = 0; index < 9; index += 1) {
        out.push(conditionalAt(image, Math.floor(index / 3), index % 3, model));
    }
    return out;
}

function joint(image: Matrix, model: Model): number {
    let product = 1;
    for (let index = 0; index < 9; index += 1) {
        const p = conditionalAt(image, Math.floor(index / 3), index % 3, model);
        product *= (image[Math.floor(index / 3)]?.[index % 3] ?? 0) === 1 ? p : 1 - p;
    }
    return product;
}

function modelFrom(frame: VisualFrame): Model {
    return {
        weights: frame.meta["weights"] as unknown as Matrix,
        mask: frame.meta["mask"] as unknown as Matrix,
        bias: Number(frame.meta["bias"]),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(9);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("PixelCNN", () => {
    it("defines a normalized distribution over all 512 binary 3x3 images", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const model = modelFrom(frames[0]!);
        let total = 0;
        for (let bits = 0; bits < 512; bits += 1) {
            const image: Matrix = [0, 1, 2].map((row) =>
                [0, 1, 2].map((col) => (bits >> (row * 3 + col)) & 1),
            );
            total += joint(image, model);
        }
        expect(total).toBeCloseTo(1, 10);
    });

    it("keeps every conditional causal", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const model = modelFrom(frames[0]!);
        const image: Matrix = [
            [1, 0, 1],
            [0, 1, 0],
            [1, 1, 0],
        ];
        const base = conditionals(image, model);
        for (let index = 0; index < 9; index += 1) {
            const flipped = image.map((row) => row.slice());
            const row = Math.floor(index / 3);
            const col = index % 3;
            flipped[row]![col] = 1 - flipped[row]![col]!;
            const changed = conditionals(flipped, model);
            for (let earlier = 0; earlier <= index; earlier += 1) {
                expect(changed[earlier]).toBeCloseTo(base[earlier]!, 12);
            }
        }
    });

    it("multiplies the recorded conditionals into the joint likelihood", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const recorded = final.meta["conditionals"] as number[];
        let product = 1;
        for (let index = 0; index < recorded.length; index += 1) {
            const observed = (mod.defaultInput as { image: Matrix }).image[Math.floor(index / 3)]![index % 3]!;
            product *= observed === 1 ? recorded[index]! : 1 - recorded[index]!;
        }
        expect(Number(final.meta["joint"])).toBeCloseTo(product, 12);
        expect(Number(final.meta["logJoint"])).toBeCloseTo(Math.log(product), 12);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["logJoint"]).toEqual(b[b.length - 1]?.meta["logJoint"]);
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
