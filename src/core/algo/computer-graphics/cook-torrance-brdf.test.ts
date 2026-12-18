/**
 * cook-torrance-brdf.test.ts - Independent half-angle oracle (N·H = cos(theta/2)),
 * nonnegativity, peak at normal incidence, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cook-torrance-brdf";
import type { VisualFrame } from "@/types";

interface Input {
    roughness: number;
    f0: number;
    metallic: number;
    albedo: number;
    samples: number;
}

const input = mod.defaultInput as Input;

function collect(value: unknown): VisualFrame[] {
    return [...mod.run(value)];
}

/** Same model, but the half vector is bypassed with N·H = V·H = cos(theta/2). */
function oracleBrdf(thetaDeg: number, data: Input): number {
    const theta = (thetaDeg * Math.PI) / 180;
    const dotNL = Math.max(Math.cos(theta), 0);
    const dotNV = 1;
    const dotNH = Math.cos(theta / 2);
    const dotVH = dotNH;
    const alpha = data.roughness * data.roughness;
    const alpha2 = alpha * alpha;
    const distribution = alpha2 / (Math.PI * Math.pow(dotNH * dotNH * (alpha2 - 1) + 1, 2));
    const k = ((data.roughness + 1) * (data.roughness + 1)) / 8;
    const g = (value: number): number => value / (value * (1 - k) + k);
    const geometry = g(dotNL) * g(dotNV);
    const fresnel = data.f0 + (1 - data.f0) * Math.pow(1 - dotVH, 5);
    const specular = dotNL <= 1e-9 ? 0 : (distribution * geometry * fresnel) / (4 * dotNL * dotNV);
    const diffuse = ((1 - fresnel) * (1 - data.metallic) * data.albedo) / Math.PI;
    return specular + diffuse;
}

describe("Cook-Torrance BRDF", () => {
    it("matches the half-angle oracle at every sampled angle", () => {
        const last = collect(input).at(-1)!;
        const values = last.meta["values"] as number[];
        expect(values.length).toBe(input.samples);
        values.forEach((value, index) => {
            const theta = (index / (input.samples - 1)) * 89;
            expect(value).toBeCloseTo(oracleBrdf(theta, input), 6);
        });
    });

    it("is nonnegative, finite, and peaks at normal incidence", () => {
        const last = collect(input).at(-1)!;
        const values = last.meta["values"] as number[];
        for (const value of values) {
            expect(Number.isFinite(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
        }
        const peak = values.reduce(
            (best, value, index) => (value > values[best]! ? index : best),
            0,
        );
        expect(peak).toBe(0);
        expect(last.meta["peak"]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(input.samples);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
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
