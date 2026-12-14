/**
 * meme-motif-discovery.test.ts - Independent EM oracle, monotone likelihood,
 * planted-motif recovery, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./meme-motif-discovery";
import type { VisualFrame } from "@/types";

const BASES = ["A", "C", "G", "T"] as const;

interface Input {
    sequences: string[];
    width: number;
    iterations: number;
    pseudocount: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function index(character: string): number {
    return Math.max(0, BASES.indexOf(character as (typeof BASES)[number]));
}

/** Independent EM written from the mixture model, not from the module. */
function oracle(input: Input, seed: string): { pwm: number[][]; history: number[]; consensus: string } {
    const { sequences, width, iterations, pseudocount } = input;
    const pwm = Array.from({ length: 4 }, () => new Array<number>(width).fill(0.25));
    for (let k = 0; k < width; k += 1) {
        const column = new Array<number>(4).fill(pseudocount);
        column[index(seed[k] as string)] += 1;
        const total = column.reduce((sum, value) => sum + value, 0);
        for (let b = 0; b < 4; b += 1) pwm[b]![k] = (column[b] as number) / total;
    }
    const history: number[] = [];
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const z: number[][] = [];
        for (const sequence of sequences) {
            const weights: number[] = [];
            for (let j = 0; j + width <= sequence.length; j += 1) {
                let product = 1;
                for (let k = 0; k < width; k += 1) product *= pwm[index(sequence[j + k] as string)]![k] as number;
                weights.push(product);
            }
            const sum = weights.reduce((total, weight) => total + weight, 0);
            z.push(weights.map((weight) => (sum > 0 ? weight / sum : 1 / weights.length)));
        }
        const counts = Array.from({ length: 4 }, () => new Array<number>(width).fill(pseudocount));
        let mass = 0;
        sequences.forEach((sequence, i) => {
            (z[i] as number[]).forEach((weight, j) => {
                mass += weight;
                for (let k = 0; k < width; k += 1) counts[index(sequence[j + k] as string)]![k] += weight;
            });
        });
        const denominator = mass + 4 * pseudocount;
        for (let b = 0; b < 4; b += 1) for (let k = 0; k < width; k += 1) pwm[b]![k] = (counts[b]![k] as number) / denominator;

        let total = 0;
        for (const sequence of sequences) {
            let sum = 0;
            for (let j = 0; j + width <= sequence.length; j += 1) {
                let product = 1;
                for (let k = 0; k < width; k += 1) product *= pwm[index(sequence[j + k] as string)]![k] as number;
                sum += product;
            }
            total += Math.log(sum / (sequence.length - width + 1));
        }
        history.push(total);
    }
    let consensus = "";
    for (let k = 0; k < width; k += 1) {
        let best = 0;
        for (let b = 1; b < 4; b += 1) if ((pwm[b]![k] as number) > (pwm[best]![k] as number)) best = b;
        consensus += BASES[best];
    }
    return { pwm, history, consensus };
}

function checkFrames(frames: VisualFrame[], sequences: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    frames.forEach((frame, step) => {
        expect(frame.stepNumber).toBe(step);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        expect(frame.meta["rows"]).toBe(sequences + 4);
        seen.add(frame.codeLineNumber as number);
    });
    expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
}

describe("Motif Discovery (EM)", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent EM oracle", () => {
        const frames = collect();
        const last = frames.at(-1)!;
        const seed = String(last.meta["seed"]);
        const expected = oracle(input, seed);
        const pwm = last.meta["pwm"] as number[][];
        expected.pwm.forEach((row, b) =>
            row.forEach((value, k) => expect(pwm[b]![k]).toBeCloseTo(value, 4)),
        );
        expect(last.meta["consensus"]).toBe(expected.consensus);
        const history = last.meta["history"] as number[];
        expect(history).toHaveLength(expected.history.length);
        expected.history.forEach((value, i) => expect(history[i]).toBeCloseTo(value, 4));
    });

    it("never decreases the log-likelihood", () => {
        const history = collect().at(-1)!.meta["history"] as number[];
        expect(history.length).toBeGreaterThan(1);
        for (let i = 1; i < history.length; i += 1) {
            expect(history[i]).toBeGreaterThanOrEqual((history[i - 1] as number) - 1e-9);
        }
    });

    it("recovers the planted motif and its sites", () => {
        const last = collect().at(-1)!;
        expect(last.meta["consensus"]).toBe("ACGT");
        expect(last.meta["bestSites"]).toEqual([2, 1, 2, 3]);
        const pwm = last.meta["pwm"] as number[][];
        for (let k = 0; k < 4; k += 1) {
            const column = pwm.map((row) => row[k] as number);
            expect(column[k]).toBe(Math.max(...column));
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames(collect(), input.sequences.length);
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
