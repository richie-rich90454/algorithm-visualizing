/**
 * switching-kalman-filter.test.ts - Mode-sequence enumeration with a plain
 * Kalman oracle, frame shape, full pseudocode coverage, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./switching-kalman-filter";

interface Model {
    observations: number[];
    modes: number;
    start: number[];
    switchMatrix: number[][];
    transition: number[];
    processNoise: number[];
    observation: number[];
    measurementNoise: number[];
    initialMean: number;
    initialVariance: number;
    maxComponents: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function gaussian(x: number, variance: number): number {
    return Math.exp((-0.5 * x * x) / variance) / Math.sqrt(2 * Math.PI * variance);
}

/** Likelihood of the observations under one fixed mode sequence. */
function fixedModeLikelihood(model: Model, sequence: number[]): number {
    let mean = model.initialMean;
    let variance = model.initialVariance;
    let probability = 1;
    for (let t = 0; t < model.observations.length; t += 1) {
        const m = sequence[t] as number;
        const a = model.transition[m] ?? 1;
        const q = model.processNoise[m] ?? 0;
        const h = model.observation[m] ?? 1;
        const r = model.measurementNoise[m] ?? 1;

        mean = a * mean;
        variance = a * a * variance + q;
        const s = h * h * variance + r;
        const innovation = (model.observations[t] ?? 0) - h * mean;
        const gain = (h * variance) / s;
        mean += gain * innovation;
        variance = (1 - gain * h) * variance;
        probability *= gaussian(innovation, s);
    }
    return probability;
}

/** Independent oracle: sum over every mode sequence. */
function brute(model: Model): number {
    const tMax = model.observations.length;
    if (tMax === 0) {
        return 0;
    }
    const sequence: number[] = [];
    let total = 0;
    const rec = (t: number): void => {
        if (t === tMax) {
            let probability = model.start[sequence[0] as number] ?? 0;
            for (let i = 1; i < tMax; i += 1) {
                probability *= model.switchMatrix[sequence[i - 1] as number]?.[sequence[i] as number] ?? 0;
            }
            total += probability * fixedModeLikelihood(model, sequence);
            return;
        }
        for (let m = 0; m < model.modes; m += 1) {
            sequence[t] = m;
            rec(t + 1);
        }
    };
    rec(0);
    return Math.log(total);
}

function answer(input: unknown): number {
    const frames = collect(input);
    return Number(frames[frames.length - 1]?.meta["logLikelihood"]);
}

describe("SwitchingKalmanFilter", () => {
    const models: Model[] = [
        { ...(mod.defaultInput as Model), maxComponents: 1000 },
        {
            observations: [0.5, 1.5, 0.2],
            modes: 1,
            start: [1],
            switchMatrix: [[1]],
            transition: [1],
            processNoise: [0.1],
            observation: [1],
            measurementNoise: [0.2],
            initialMean: 0,
            initialVariance: 1,
            maxComponents: 10,
        },
        {
            observations: [1, -1, 0.5],
            modes: 2,
            start: [0.5, 0.5],
            switchMatrix: [
                [0.6, 0.4],
                [0.3, 0.7],
            ],
            transition: [1.1, 0.8],
            processNoise: [0.2, 0.05],
            observation: [1, 1.2],
            measurementNoise: [0.4, 0.1],
            initialMean: 0.2,
            initialVariance: 0.8,
            maxComponents: 100,
        },
        {
            observations: [],
            modes: 2,
            start: [0.5, 0.5],
            switchMatrix: [
                [0.9, 0.1],
                [0.2, 0.8],
            ],
            transition: [1, 1],
            processNoise: [0.1, 0.1],
            observation: [1, 1],
            measurementNoise: [0.2, 0.2],
            initialMean: 0,
            initialVariance: 1,
            maxComponents: 4,
        },
    ];

    it("matches mode-sequence enumeration when no components are pruned", () => {
        for (const model of models) {
            expect(answer(model)).toBeCloseTo(brute(model), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.edges).toEqual([]);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
