/**
 * gillespie-algorithm.test.ts - Exact event-draw formula, population
 * conservation, pure-death extinction-time law, frame shape, coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { propensities, sampleEvent } from "./gillespie-algorithm";
import type { VisualFrame } from "@/types";

interface Input {
    initial: number[];
    reactions: { name: string; rate: number; reactants: number[]; change: number[] }[];
    steps: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[], species: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(species);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const state = frame.meta["state"] as number[];
        expect(state.every((count) => count >= 0)).toBe(true);
    });
    const seen = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(seen.has(line)).toBe(true);
}

describe("Gillespie Algorithm", () => {
    it("draws the exact exponential wait and categorical reaction", () => {
        const reactions = (mod.defaultInput as Input).reactions;
        expect(propensities([10, 5, 0], reactions)).toEqual([2.5, 1, 0].slice(0, 2));
        const draw = sampleEvent([10, 5, 0], reactions, 0.5, 0.8);
        expect(draw.total).toBeCloseTo(3.5, 12);
        expect(draw.tau).toBeCloseTo(-Math.log(0.5) / 3.5, 12);
        expect(draw.index).toBe(1);
        expect(sampleEvent([0, 0, 0], reactions, 0.5, 0.8).index).toBe(-1);
        expect(sampleEvent([0, 0, 0], reactions, 0.5, 0.8).tau).toBe(Infinity);
    });

    it("conserves the population across every frame", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.initial.length);
        for (const frame of frames) {
            const state = frame.meta["state"] as number[];
            expect(state.reduce((sum, value) => sum + value, 0)).toBe(input.initial.reduce((sum, value) => sum + value, 0));
        }
    });

    it("samples extinction times with the exact pure-death mean", () => {
        const m = 4;
        const k = 0.5;
        const runs = 300;
        const times: number[] = [];
        for (let i = 0; i < runs; i += 1) {
            const frames = [...mod.run({
                initial: [m],
                reactions: [{ name: "death", rate: k, reactants: [0], change: [-1] }],
                steps: m,
                seed: 12345 + i * 7919,
            })];
            times.push(Number(frames.at(-1)!.meta["time"]));
        }
        const mean = times.reduce((sum, value) => sum + value, 0) / runs;
        let harmonic = 0;
        let second = 0;
        for (let i = 1; i <= m; i += 1) {
            harmonic += 1 / i;
            second += 1 / (i * i);
        }
        const expected = harmonic / k;
        const standardError = Math.sqrt(second / (k * k) / runs);
        expect(Math.abs(mean - expected)).toBeLessThan(4 * standardError);
        expect(times.every((value) => value > 0)).toBe(true);
    });

    it("emits deterministic frames and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(first));
        expect(first.length).toBe(122);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(122);
        expect(generator.next().done).toBe(true);
    });
});
