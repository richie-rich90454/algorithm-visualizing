/**
 * photometric-stereo.test.ts - Synthetic-ground-truth oracle, least-squares
 * residual, unit normals, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./photometric-stereo";
import type { VisualFrame } from "@/types";

type Vec3 = [number, number, number];

interface Input {
    images: number[][][];
    lights: number[][];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(v: Vec3): Vec3 {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}

/** Build images from a known normal field and albedo, independently of the module. */
function synthesize(size: number): { input: Input; normals: Vec3[][]; albedo: number[][] } {
    const lights = [
        [0.2, 0.3, 1],
        [-0.4, 0.1, 1],
        [0.1, -0.5, 1],
        [0.3, 0.4, 1],
    ].map((light) => normalize(light as Vec3));
    const normals: Vec3[][] = [];
    const albedo: number[][] = [];
    for (let r = 0; r < size; r += 1) {
        const normalRow: Vec3[] = [];
        const albedoRow: number[] = [];
        for (let c = 0; c < size; c += 1) {
            normalRow.push(normalize([0.2 * (c - (size - 1) / 2), 0.2 * ((size - 1) / 2 - r), 1]));
            albedoRow.push(0.6 + 0.02 * (r + c));
        }
        normals.push(normalRow);
        albedo.push(albedoRow);
    }
    const images = lights.map((light) =>
        Array.from({ length: size }, (_row, r) =>
            Array.from({ length: size }, (_col, c) => {
                const n = normals[r]![c]!;
                const shade = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
                return (albedo[r]![c] as number) * shade;
            }),
        ),
    );
    return { input: { images, lights }, normals, albedo };
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
}

describe("Photometric Stereo", () => {
    it("recovers the synthetic normals and albedo", () => {
        const size = 4;
        const { input, normals, albedo } = synthesize(size);
        const last = collect(input).at(-1)!;
        const normalMap = last.meta["normalMap"] as number[][][];
        const albedoMap = last.meta["albedoMap"] as number[][];
        for (let r = 0; r < size; r += 1) {
            for (let c = 0; c < size; c += 1) {
                const truth = normals[r]![c]!;
                const got = normalMap[r]![c]!;
                expect(got[0]).toBeCloseTo(truth[0], 3);
                expect(got[1]).toBeCloseTo(truth[1], 3);
                expect(got[2]).toBeCloseTo(truth[2], 3);
                expect(albedoMap[r]![c]).toBeCloseTo(albedo[r]![c] as number, 3);
            }
        }
    });

    it("reproduces the input intensities from the recovered maps", () => {
        const size = 4;
        const { input } = synthesize(size);
        const last = collect(input).at(-1)!;
        const normalMap = last.meta["normalMap"] as number[][][];
        const albedoMap = last.meta["albedoMap"] as number[][];
        input.images.forEach((image, k) => {
            const light = input.lights[k]!;
            for (let r = 0; r < size; r += 1) {
                for (let c = 0; c < size; c += 1) {
                    const n = normalMap[r]![c]!;
                    const g = n.map((value) => value * (albedoMap[r]![c] as number));
                    const predicted = g[0]! * light[0]! + g[1]! * light[1]! + g[2]! * light[2]!;
                    expect(predicted).toBeCloseTo(image[r]![c] as number, 3);
                }
            }
        });
    });

    it("returns unit normals wherever the albedo is positive", () => {
        const last = collect().at(-1)!;
        const normalMap = last.meta["normalMap"] as number[][][];
        const albedoMap = last.meta["albedoMap"] as number[][];
        albedoMap.forEach((row, r) =>
            row.forEach((value, c) => {
                if (value > 1e-6) {
                    const n = normalMap[r]![c]!;
                    expect(Math.hypot(n[0]!, n[1]!, n[2]!)).toBeCloseTo(1, 5);
                }
            }),
        );
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const input = mod.defaultInput as Input;
        checkFrames(collect(), input.images[0]!.length, input.images[0]![0]!.length);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
