/**
 * phong-shading.test.ts – Algebraic-identity oracle (R·V = 2(N·L)(N·V) − L·V),
 * intensity range, frame shape, line coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./phong-shading";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function normalize(v: [number, number, number]): [number, number, number] {
    const length = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}

/**
 * Independent Phong evaluator using the identity
 * (2(N·L)N − L)·V = 2(N·L)(N·V) − (L·V) instead of building R explicitly.
 */
function oracleIntensity(x: number, y: number, light: [number, number, number]): number {
    const n = normalize([x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))]);
    const nl = Math.max(n[0] * light[0] + n[1] * light[1] + n[2] * light[2], 0);
    const nv = n[2];
    const lv = light[2];
    const spec = 0.5 * Math.pow(Math.max(2 * nl * nv - lv, 0), 32);
    return Math.min(1, Math.max(0, 0.1 + 0.7 * nl + spec));
}

describe("PhongShading", () => {
    it("matches the algebraic-identity oracle on the sphere", () => {
        for (const size of [8, 11]) {
            const light: [number, number, number] = normalize([-0.5, 0.6, 0.8]);
            const frames = collect({ size, light });
            const last = frames[frames.length - 1]!;
            const image = last.meta["intensity"] as Array<Array<number | null>>;
            for (let row = 0; row < size; row += 1) {
                for (let col = 0; col < size; col += 1) {
                    const x = ((col + 0.5) / size) * 2 - 1;
                    const y = 1 - ((row + 0.5) / size) * 2;
                    if (x * x + y * y > 1) {
                        expect(image[row]![col]).toBeNull();
                    } else {
                        expect(image[row]![col]).toBeCloseTo(oracleIntensity(x, y, light), 4);
                    }
                }
            }
        }
    });

    it("keeps every intensity in range and puts the highlight toward the light", () => {
        const frames = collect(mod.defaultInput);
        const image = frames[frames.length - 1]!.meta["intensity"] as Array<Array<number | null>>;
        let brightest = -1;
        let brightestX = 0;
        let brightestY = 0;
        const size = image.length;
        for (let row = 0; row < size; row += 1) {
            for (let col = 0; col < size; col += 1) {
                const value = image[row]![col];
                if (value === null) continue;
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(1);
                if (value > brightest) {
                    brightest = value;
                    brightestX = ((col + 0.5) / size) * 2 - 1;
                    brightestY = 1 - ((row + 0.5) / size) * 2;
                }
            }
        }
        const light = normalize([-0.5, 0.6, 0.8]);
        expect(brightestX).toBeLessThan(0);
        expect(brightestY).toBeGreaterThan(0);
        expect(brightestX * light[0] + brightestY * light[1]).toBeGreaterThan(0);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(8 * 8);
            expect(frame.edges).toHaveLength(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
