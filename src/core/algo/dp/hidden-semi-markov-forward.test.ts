/**
 * hidden-semi-markov-forward.test.ts - Exhaustive segmentation cross-check,
 * frame shape, full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hidden-semi-markov-forward";

interface Model {
    observations: number[];
    states: string[];
    start: number[];
    transition: number[][];
    duration: number[][];
    emission: number[][];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: sum the probability of every segmentation. */
function brute(model: Model): number {
    const { observations, start, transition, duration, emission } = model;
    const total = observations.length;
    const states = start.length;
    const rec = (t: number, first: boolean, prev: number): number => {
        if (t === total) {
            return 1;
        }
        let sum = 0;
        for (let s = 0; s < states; s += 1) {
            const durations = duration[s] ?? [];
            for (let d = 1; d <= Math.min(durations.length, total - t); d += 1) {
                const dur = durations[d - 1] ?? 0;
                if (dur === 0) {
                    continue;
                }
                let emit = 1;
                for (let u = 0; u < d; u += 1) {
                    emit *= emission[s]?.[observations[t + u] ?? 0] ?? 0;
                }
                const initial = first ? (start[s] ?? 0) : (transition[prev]?.[s] ?? 0);
                if (initial === 0 || emit === 0) {
                    continue;
                }
                sum += initial * dur * emit * rec(t + d, false, s);
            }
        }
        return sum;
    };
    return rec(0, true, -1);
}

function likelihood(input: Model): number {
    const frames = collect(input);
    const last = frames[frames.length - 1];
    return Number(last?.meta["total"]);
}

describe("HiddenSemiMarkovForward", () => {
    const cases: Model[] = [
        mod.defaultInput as Model,
        {
            observations: [1, 1, 1],
            states: ["A"],
            start: [1],
            transition: [[1]],
            duration: [[1]],
            emission: [[0.5, 0.5]],
        },
        {
            observations: [0, 1, 0],
            states: ["A", "B"],
            start: [0.5, 0.5],
            transition: [
                [0.5, 0.5],
                [0.5, 0.5],
            ],
            duration: [[1], [1]],
            emission: [
                [0.9, 0.1],
                [0.1, 0.9],
            ],
        },
        {
            observations: [0, 0, 1, 0],
            states: ["A", "B"],
            start: [0.3, 0.7],
            transition: [
                [0.2, 0.8],
                [0.6, 0.4],
            ],
            duration: [
                [0.6, 0.4],
                [0.1, 0.9],
            ],
            emission: [
                [0.7, 0.3],
                [0.4, 0.6],
            ],
        },
        {
            observations: [],
            states: ["A"],
            start: [1],
            transition: [[1]],
            duration: [[1]],
            emission: [[1]],
        },
    ];

    it("matches exhaustive segmentation on small models", () => {
        for (const model of cases) {
            expect(likelihood(model)).toBeCloseTo(brute(model), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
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
