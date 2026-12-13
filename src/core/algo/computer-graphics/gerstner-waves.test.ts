/**
 * gerstner-waves.test.ts - Independent displacement oracle, flat-water
 * reduction, amplitude bound, non-folding Jacobian, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./gerstner-waves";
import type { VisualFrame } from "@/types";

interface Wave {
    amplitude: number;
    wavelength: number;
    steepness: number;
    direction: [number, number];
    speed: number;
}

interface Input {
    waves: Wave[];
    samples: number;
    span: number;
    steps: number;
    dt: number;
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent evaluation straight from the Gerstner formula. */
function referenceSurface(task: Input, time: number): Array<[number, number]> {
    const n = task.waves.length;
    return Array.from({ length: task.samples }, (_unused, s) => {
        const x0 = (s / (task.samples - 1)) * task.span;
        let shift = 0;
        let height = 0;
        for (const wave of task.waves) {
            const length = Math.hypot(wave.direction[0], wave.direction[1]);
            const dx = wave.direction[0] / length;
            const k = (2 * Math.PI) / wave.wavelength;
            const omega = k * wave.speed;
            const phase = k * dx * x0 - omega * time;
            const q = wave.steepness / (k * wave.amplitude * n);
            shift += q * wave.amplitude * dx * Math.cos(phase);
            height += wave.amplitude * Math.sin(phase);
        }
        return [x0 + shift, height];
    });
}

describe("Gerstner Waves", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent displacement formula at every placed surface", () => {
        const placed = framesOf(input).filter((frame) => frame.codeLineNumber === 6);
        expect(placed.length).toBe(input.steps);
        for (const frame of placed) {
            const expected = referenceSurface(input, Number(frame.meta["time"]));
            const actual = frame.meta["surface"] as number[][];
            expect(actual.length).toBe(input.samples);
            expected.forEach((point, index) => {
                expect(actual[index]![0]).toBeCloseTo(point[0], 5);
                expect(actual[index]![1]).toBeCloseTo(point[1], 5);
            });
        }
    });

    it("reduces to a plain sum of sines when the steepness is zero", () => {
        const flat = input.waves.map((wave) => ({ ...wave, steepness: 0 }));
        const frames = framesOf({ ...input, waves: flat, steps: 4 });
        for (const frame of frames.filter((f) => f.codeLineNumber === 6)) {
            const surface = frame.meta["surface"] as number[][];
            surface.forEach((point, index) => {
                expect(point[0]).toBeCloseTo((index / (input.samples - 1)) * input.span, 6);
            });
        }
    });

    it("never exceeds the summed amplitude", () => {
        const bound = input.waves.reduce((sum, wave) => sum + wave.amplitude, 0);
        for (const frame of framesOf(input)) {
            for (const point of frame.meta["surface"] as number[][]) {
                expect(Math.abs(point[1]!)).toBeLessThanOrEqual(bound + 1e-9);
            }
        }
    });

    it("does not fold the surface while every steepness is at most one", () => {
        const steep = input.waves.map((wave) => ({ ...wave, steepness: 0.95 }));
        const frames = framesOf({ ...input, waves: steep, steps: 3 });
        for (const frame of frames) {
            expect(Number(frame.meta["jacobianMin"])).toBeGreaterThan(0);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = framesOf(input);
        expect(frames.length).toBeLessThan(500);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBe(input.samples);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            expect(frame.edges.length).toBe(input.samples - 1);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
