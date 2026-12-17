/**
 * normal-mapping.test.ts - Independent per-pixel shading oracle, unit-normal
 * invariant, flat and ramp analytic cases, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./normal-mapping";
import type { VisualFrame } from "@/types";

interface Input {
    height: number[][];
    strength: number;
    light: [number, number, number];
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

function unit(vector: number[]): [number, number, number] {
    const length = Math.hypot(vector[0] ?? 0, vector[1] ?? 0, vector[2] ?? 0);
    return length > 0
        ? [(vector[0] ?? 0) / length, (vector[1] ?? 0) / length, (vector[2] ?? 0) / length]
        : [0, 0, 1];
}

/** Independent re-derivation of the shading pipeline. */
function oracle(task: Input): { intensity: number[][]; normals: number[][][] } {
    const rows = task.height.length;
    const cols = task.height[0]?.length ?? 0;
    const peak = Math.max(1, ...task.height.flat());
    const field = task.height.map((row) => row.map((value) => value / peak));
    const light = unit(task.light);
    const half = unit([light[0], light[1], light[2] + 1]);
    const clamp = (value: number, low: number, high: number): number =>
        Math.max(low, Math.min(high, value));
    const sample = (r: number, c: number): number =>
        field[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;
    const intensity: number[][] = [];
    const normals: number[][][] = [];
    for (let r = 0; r < rows; r += 1) {
        intensity.push([]);
        normals.push([]);
        for (let c = 0; c < cols; c += 1) {
            const dhdu = (sample(r, c + 1) - sample(r, c - 1)) / 2;
            const dhdv = (sample(r + 1, c) - sample(r - 1, c)) / 2;
            const normal = unit([-task.strength * dhdu, -task.strength * dhdv, 1]);
            normals[r]!.push(normal);
            const diffuse = Math.max(
                0,
                normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2],
            );
            const specular =
                Math.max(0, normal[0] * half[0] + normal[1] * half[1] + normal[2] * half[2]) ** 16;
            intensity[r]!.push(Math.min(1, 0.15 + 0.7 * diffuse + 0.3 * specular));
        }
    }
    return { intensity, normals };
}

describe("Normal mapping", () => {
    it("matches the independent shading oracle", () => {
        const expected = oracle(input);
        const last = framesOf().at(-1)!;
        const actualIntensity = last.meta["intensity"] as number[][];
        const actualNormals = last.meta["normals"] as number[][][];
        expected.intensity.forEach((row, r) =>
            row.forEach((value, c) => {
                expect(actualIntensity[r]?.[c] as number).toBeCloseTo(value, 5);
                expected.normals[r]?.[c]?.forEach((component, k) =>
                    expect(actualNormals[r]?.[c]?.[k] as number).toBeCloseTo(component, 5),
                );
            }),
        );
    });

    it("keeps every shading normal a unit vector pointing outward", () => {
        const normals = framesOf().at(-1)?.meta["normals"] as number[][][];
        for (const row of normals) {
            for (const normal of row) {
                expect(
                    Math.hypot(normal[0] as number, normal[1] as number, normal[2] as number),
                ).toBeCloseTo(1, 4);
                expect(normal[2] as number).toBeGreaterThan(0);
            }
        }
    });

    it("returns the flat normal for a constant height field", () => {
        const last = framesOf({
            ...input,
            height: Array.from({ length: 4 }, () => new Array<number>(4).fill(5)),
        }).at(-1)!;
        const normals = last.meta["normals"] as number[][][];
        for (const row of normals) {
            for (const normal of row) {
                expect(normal[0]).toBeCloseTo(0, 9);
                expect(normal[1]).toBeCloseTo(0, 9);
                expect(normal[2]).toBeCloseTo(1, 9);
            }
        }
        const light = unit(input.light);
        const diffuse = last.meta["diffuse"] as number[][];
        expect(diffuse[1]?.[1] as number).toBeCloseTo(Math.max(0, light[2]), 6);
    });

    it("returns a constant normal on a linear ramp away from the border", () => {
        const ramp = Array.from({ length: 4 }, () => Array.from({ length: 6 }, (_unused, c) => c));
        const last = framesOf({ ...input, height: ramp }).at(-1)!;
        const normals = last.meta["normals"] as number[][][];
        const interior = normals[1]?.slice(1, 5) ?? [];
        for (const normal of interior) {
            expect(normal[0]).toBeCloseTo(interior[0]?.[0] as number, 9);
            expect(normal[1]).toBeCloseTo(interior[0]?.[1] as number, 9);
        }
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        const pixels = input.height.length * (input.height[0]?.length ?? 0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(pixels);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
