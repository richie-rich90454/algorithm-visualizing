/**
 * bilinear-texture-sampling.test.ts - Independent four-term bilinear oracle,
 * convex weights, texel-center identity, constant texture, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bilinear-texture-sampling";
import type { VisualFrame } from "@/types";

interface Sample {
    u: number;
    v: number;
}
interface Input {
    texture: number[][];
    samples: Sample[];
}

/** Direct expansion of the bilinear basis, written independently of the module. */
function oracle(texture: number[][], { u, v }: Sample): number {
    const height = texture.length;
    const width = texture[0]?.length ?? 1;
    const x = Math.min(1, Math.max(0, u)) * (width - 1);
    const y = Math.min(1, Math.max(0, v)) * (height - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, width - 1);
    const y1 = Math.min(y0 + 1, height - 1);
    const fx = x - x0;
    const fy = y - y0;
    const at = (r: number, c: number): number => texture[r]?.[c] ?? 0;
    return (
        at(y0, x0) * (1 - fx) * (1 - fy) +
        at(y0, x1) * fx * (1 - fy) +
        at(y1, x0) * (1 - fx) * fy +
        at(y1, x1) * fx * fy
    );
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Bilinear texture sampling", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent bilinear oracle for every sample", () => {
        const frames = collect(input);
        const values = frames.at(-1)!.meta["values"] as number[];
        input.samples.forEach((sample, index) => {
            expect(values[index]).toBeCloseTo(oracle(input.texture, sample), 5);
        });
    });

    it("uses four nonnegative weights that sum to one", () => {
        const frames = collect(input);
        const weightFrames = frames.filter((f) => Array.isArray(f.meta["weights"]));
        expect(weightFrames.length).toBe(input.samples.length);
        for (const frame of weightFrames) {
            const weights = frame.meta["weights"] as number[];
            expect(weights).toHaveLength(4);
            expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
            for (const weight of weights) expect(weight).toBeGreaterThanOrEqual(0);
        }
    });

    it("returns the texel exactly at texel centers", () => {
        const texture = input.texture;
        const height = texture.length;
        const width = texture[0]?.length ?? 1;
        const samples: Sample[] = [];
        for (let r = 0; r < height; r += 1) {
            for (let c = 0; c < width; c += 1) {
                samples.push({ u: c / (width - 1), v: r / (height - 1) });
            }
        }
        const values = collect({ texture, samples }).at(-1)!.meta["values"] as number[];
        samples.forEach((sample, index) => {
            const row = Math.round(sample.v * (height - 1));
            const col = Math.round(sample.u * (width - 1));
            expect(values[index]).toBeCloseTo(texture[row]![col]!, 6);
        });
    });

    it("reproduces a constant texture everywhere", () => {
        const texture = Array.from({ length: 3 }, () => [7, 7, 7, 7]);
        const samples: Sample[] = [
            { u: 0.1, v: 0.9 },
            { u: 0.5, v: 0.5 },
            { u: 1, v: 0 },
        ];
        const values = collect({ texture, samples }).at(-1)!.meta["values"] as number[];
        for (const value of values) expect(value).toBeCloseTo(7, 9);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const texels = input.texture.length * (input.texture[0]?.length ?? 1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(texels);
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
