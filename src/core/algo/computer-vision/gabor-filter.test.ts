/**
 * gabor-filter.test.ts - Independent kernel and convolution oracle, zero-mean
 * property, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gabor-filter";
import type { VisualFrame } from "@/types";

type Image = number[][];
interface Input {
    image: Image;
    orientations: number[];
    sigma: number;
    lambda: number;
    gamma: number;
    psi: number;
    size: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent reimplementation: direct offsets, naive convolution, energies. */
function oracle(input: Input): Record<string, number> {
    const { image, orientations, sigma, lambda, gamma, psi, size } = input;
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const radius = Math.floor(size / 2);
    const energies: Record<string, number> = {};
    for (const theta of orientations) {
        const rad = (theta * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const kernel: number[][] = [];
        let sum = 0;
        for (let i = 0; i < size; i += 1) {
            const line: number[] = [];
            for (let j = 0; j < size; j += 1) {
                const x = j - radius;
                const y = i - radius;
                const xp = x * cos + y * sin;
                const yp = -x * sin + y * cos;
                const value =
                    Math.exp(-(xp * xp + gamma * gamma * yp * yp) / (2 * sigma * sigma)) *
                    Math.cos((2 * Math.PI * xp) / lambda + psi);
                line.push(value);
                sum += value;
            }
            kernel.push(line);
        }
        const mean = sum / (size * size);
        let energy = 0;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                let acc = 0;
                for (let i = 0; i < size; i += 1) {
                    for (let j = 0; j < size; j += 1) {
                        const ir = r + i - radius;
                        const ic = c + j - radius;
                        if (ir < 0 || ic < 0 || ir >= rows || ic >= cols) continue;
                        acc += (image[ir]?.[ic] ?? 0) * ((kernel[i]?.[j] ?? 0) - mean);
                    }
                }
                energy += acc * acc;
            }
        }
        energies[String(theta)] = energy;
    }
    return energies;
}

describe("Gabor Filter Bank", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent kernel and convolution oracle", () => {
        const expected = oracle(input);
        const actual = collect(input).at(-1)!.meta["energies"] as Record<string, number>;
        for (const [theta, energy] of Object.entries(expected)) {
            expect(actual[theta]).toBeCloseTo(energy, 4);
        }
    });

    it("builds zero-mean kernels", () => {
        const frames = collect(input);
        const kernelFrames = frames.filter((frame) => frame.codeLineNumber === 4);
        expect(kernelFrames.length).toBeGreaterThan(0);
        for (const frame of kernelFrames) {
            const kernel = frame.meta["kernel"] as number[][];
            const total = kernel.flat().reduce((acc, value) => acc + value, 0);
            expect(total).toBeCloseTo(0, 4);
        }
    });

    it("gives a flat region a zero interior response", () => {
        const flat = {
            image: [
                [3, 3, 3, 3, 3],
                [3, 3, 3, 3, 3],
                [3, 3, 3, 3, 3],
                [3, 3, 3, 3, 3],
                [3, 3, 3, 3, 3],
            ],
            orientations: [0, 90],
            sigma: 2,
            lambda: 4,
            gamma: 0.5,
            psi: 0,
            size: 3,
        };
        const frames = collect(flat);
        const convolution = frames.filter((frame) => frame.codeLineNumber === 5);
        expect(convolution.length).toBe(2);
        for (const frame of convolution) {
            const response = frame.meta["response"] as number[][];
            // The zero-mean kernel cancels a constant interior; only the padded border deviates.
            for (let r = 1; r < response.length - 1; r += 1) {
                for (let c = 1; c < (response[r]?.length ?? 0) - 1; c += 1) {
                    expect(response[r]?.[c]).toBeCloseTo(0, 6);
                }
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.image.length * (input.image[0]?.length ?? 0));
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
