/**
 * turbo-code-decoding.test.ts - Independent polynomial-division encoder
 * oracle, exact brute-force posterior for one BCJR pass, ML list-decoding
 * oracle for the final decision, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./turbo-code-decoding";
import type { VisualFrame } from "@/types";

interface Input {
    info: number[];
    corrupt: number[];
    iterations: number;
    interleaver: number[];
    reliability: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function logAdd(a: number, b: number): number {
    if (a === -Infinity) return b;
    if (b === -Infinity) return a;
    const m = Math.max(a, b);
    return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

/** Independent RSC encoder: solve f·g0 = u as a power series, then p = f·g1. */
function referenceEncode(bits: number[]): number[] {
    const feedback: number[] = [];
    for (let i = 0; i < bits.length; i += 1) {
        let value = bits[i] as number;
        for (let j = 1; j <= 2 && i - j >= 0; j += 1) value ^= (feedback[i - j] as number) & 1;
        feedback.push(value);
    }
    return feedback.map((value, i) => value ^ (i >= 2 ? (feedback[i - 2] as number) : 0));
}

function allWords(k: number): number[][] {
    return Array.from({ length: 2 ** k }, (_, mask) =>
        Array.from({ length: k }, (_, bit) => (mask >> (k - 1 - bit)) & 1),
    );
}

function checkFrames(frames: VisualFrame[], k: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(k);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Turbo Code Decoding", () => {
    const input = mod.defaultInput as Input;

    it("encodes each component exactly like polynomial division by g0", () => {
        const final = collect(input).at(-1)!;
        const transmitted = final.meta["transmitted"] as number[];
        const k = input.info.length;
        const interleaved = input.interleaver.map((source) => input.info[source] as number);
        expect(transmitted.slice(0, k)).toEqual(input.info);
        expect(transmitted.slice(k, 2 * k)).toEqual(referenceEncode(input.info));
        expect(transmitted.slice(2 * k)).toEqual(referenceEncode(interleaved));
    });

    it("computes the exact BCJR posterior and extrinsic values", () => {
        const frame = collect(input).find((item) => item.meta["stage"] === "decode-1" && item.meta["posterior1"])!;
        expect(frame).toBeDefined();
        const systematic = frame.meta["systematic"] as number[];
        const parity = frame.meta["parity1"] as number[];
        const prior = frame.meta["prior1"] as number[];
        const extrinsic = frame.meta["extrinsic1"] as number[];
        const k = systematic.length;
        const sums: number[][] = [
            new Array<number>(k).fill(-Infinity),
            new Array<number>(k).fill(-Infinity),
        ];
        for (const word of allWords(k)) {
            const parityWord = referenceEncode(word);
            let metric = 0;
            for (let i = 0; i < k; i += 1) {
                metric += (systematic[i] as number) * (word[i] as number);
                metric += (parity[i] as number) * (parityWord[i] as number);
                metric += (prior[i] as number) * (word[i] as number);
            }
            for (let i = 0; i < k; i += 1) {
                (sums[word[i] as number] as number[])[i] = logAdd((sums[word[i] as number] as number[])[i] as number, metric);
            }
        }
        for (let i = 0; i < k; i += 1) {
            const posterior = ((sums[1] as number[])[i] as number) - ((sums[0] as number[])[i] as number);
            expect(extrinsic[i]).toBeCloseTo(posterior - (systematic[i] as number) - (prior[i] as number), 6);
        }
    });

    it("matches a brute-force maximum-likelihood decision", () => {
        const final = collect(input).at(-1)!;
        const received = final.meta["received"] as number[];
        const k = input.info.length;
        let bestWord: number[] = [];
        let bestMetric = -Infinity;
        for (const word of allWords(k)) {
            const interleaved = input.interleaver.map((source) => word[source] as number);
            const codeword = [...word, ...referenceEncode(word), ...referenceEncode(interleaved)];
            const metric = codeword.reduce((sum, bit, i) => sum + bit * (received[i] as number), 0);
            if (metric > bestMetric) {
                bestMetric = metric;
                bestWord = word;
            }
        }
        expect(final.meta["decision"]).toEqual(bestWord);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        checkFrames(frames, input.info.length);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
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
