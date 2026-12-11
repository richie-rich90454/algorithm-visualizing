import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import module from "./perona-malik-anisotropic-diffusion";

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

/** Independent per-iteration recurrence used as a brute-force reference. */
function referenceDiffuse(image: number[][], iterations: number, lambda: number, kappa: number): number[][] {
    const rows = image.length;
    const cols = image[0]!.length;
    let current = image.map((row) => row.map((v) => Math.max(0, Math.min(255, v))));
    const neighbors: Array<[number, number]> = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ];
    for (let it = 0; it < iterations; it += 1) {
        const next = current.map((row) => [...row]);
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let flow = 0;
                for (const [dr, dc] of neighbors) {
                    const rr = Math.max(0, Math.min(rows - 1, r + dr));
                    const cc = Math.max(0, Math.min(cols - 1, c + dc));
                    if (rr !== r + dr || cc !== c + dc) continue;
                    const d = current[rr]![cc]! - current[r]![c]!;
                    flow += Math.exp(-((d / kappa) ** 2)) * d;
                }
                next[r]![c] = current[r]![c]! + lambda * flow;
            }
        }
        current = next;
    }
    return current;
}

describe("Perona-Malik Anisotropic Diffusion", () => {
    it("terminates with well-formed frames covering every pseudocode line", () => {
        checkFrames(framesOf(module.defaultInput));
    });

    it("matches the independent recurrence", () => {
        const { image, iterations, lambda, kappa } = module.defaultInput as {
            image: number[][];
            iterations: number;
            lambda: number;
            kappa: number;
        };
        const frames = framesOf(module.defaultInput);
        const finalImage = frames[frames.length - 1]!.meta.image as number[][];
        const expected = referenceDiffuse(image, iterations, lambda, kappa);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < expected[0]!.length; c += 1) {
                expect(finalImage[r]![c]).toBeCloseTo(expected[r]![c]!, 4);
            }
        }
    });

    it("preserves the mean and leaves a constant image unchanged", () => {
        const { image } = module.defaultInput as { image: number[][] };
        const frames = framesOf(module.defaultInput);
        const finalImage = frames[frames.length - 1]!.meta.image as number[][];
        const mean = (grid: number[][]) => grid.flat().reduce((s, v) => s + v, 0) / grid.flat().length;
        expect(mean(finalImage)).toBeCloseTo(mean(image), 4);

        const constant = Array.from({ length: 5 }, () => Array.from({ length: 6 }, () => 42));
        const constantFrames = framesOf({ image: constant, iterations: 4 });
        const constantFinal = constantFrames[constantFrames.length - 1]!.meta.image as number[][];
        for (const row of constantFinal) for (const v of row) expect(v).toBeCloseTo(42, 9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(module.defaultInput))).toBe(
            JSON.stringify(framesOf(module.defaultInput)),
        );
    });
});
