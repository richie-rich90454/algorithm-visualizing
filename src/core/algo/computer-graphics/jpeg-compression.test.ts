/**
 * jpeg-compression.test.ts - Independent DCT, quantization, zigzag
 * permutation, run-length reconstruction, inverse-transform round trip,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./jpeg-compression";
import type { VisualFrame } from "@/types";

const N = 8;

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent DCT-II, written straight from the definition. */
function oracleDct(block: number[][]): number[][] {
    const out = Array.from({ length: N }, () => new Array<number>(N).fill(0));
    const c = (k: number): number => (k === 0 ? Math.SQRT1_2 : 1);
    for (let v = 0; v < N; v += 1) {
        for (let u = 0; u < N; u += 1) {
            let sum = 0;
            for (let y = 0; y < N; y += 1) {
                for (let x = 0; x < N; x += 1) {
                    sum +=
                        (block[y]![x]! - 128) *
                        Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N)) *
                        Math.cos(((2 * y + 1) * v * Math.PI) / (2 * N));
                }
            }
            out[v]![u] = 0.25 * c(u) * c(v) * sum;
        }
    }
    return out;
}

/** Independent inverse DCT, then add the level shift back. */
function oracleInverse(coefficients: number[][]): number[][] {
    const out = Array.from({ length: N }, () => new Array<number>(N).fill(0));
    const c = (k: number): number => (k === 0 ? Math.SQRT1_2 : 1);
    for (let y = 0; y < N; y += 1) {
        for (let x = 0; x < N; x += 1) {
            let sum = 0;
            for (let v = 0; v < N; v += 1) {
                for (let u = 0; u < N; u += 1) {
                    sum +=
                        c(u) *
                        c(v) *
                        coefficients[v]![u]! *
                        Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N)) *
                        Math.cos(((2 * y + 1) * v * Math.PI) / (2 * N));
                }
            }
            out[y]![x] = 0.25 * sum + 128;
        }
    }
    return out;
}

function standardZigzag(): Array<[number, number]> {
    const order: Array<[number, number]> = [];
    for (let sum = 0; sum < 2 * N - 1; sum += 1) {
        const diagonal: Array<[number, number]> = [];
        for (let row = 0; row < N; row += 1) {
            const col = sum - row;
            if (col >= 0 && col < N) diagonal.push([row, col]);
        }
        if (sum % 2 === 0) diagonal.reverse();
        order.push(...diagonal);
    }
    return order;
}

describe("JPEG block compression", () => {
    const input = mod.defaultInput as { block: number[][]; quality: number };

    it("matches an independent DCT on the default block", () => {
        const meta = drain(input).at(-1)!.meta;
        const expected = oracleDct(input.block);
        const actual = meta["dct"] as number[][];
        expected.forEach((line, v) => line.forEach((value, u) => expect(actual[v]![u]).toBeCloseTo(value, 4)));
    });

    it("quantizes by the scaled table and scans a true permutation", () => {
        const meta = drain(input).at(-1)!.meta;
        const dct = meta["dct"] as number[][];
        const quant = meta["quantTable"] as number[][];
        const quantized = meta["quantized"] as number[][];
        for (let v = 0; v < N; v += 1) {
            for (let u = 0; u < N; u += 1) {
                expect(quantized[v]![u]).toBe(
                    (() => {
                        const rounded = Math.round(dct[v]![u]! / quant[v]![u]!);
                        return rounded === 0 ? 0 : rounded;
                    })(),
                );
            }
        }
        const order = (meta["zigzagOrder"] as string[]).map((entry) => entry.split(",").map(Number));
        expect(order).toHaveLength(64);
        expect(new Set(order.map(([r, c]) => `${r},${c}`)).size).toBe(64);
        expect(order).toEqual(standardZigzag());
    });

    it("reconstructs the quantized coefficients from the token stream", () => {
        const meta = drain(input).at(-1)!.meta;
        const values = meta["zigzagValues"] as number[];
        const tokens = (meta["tokens"] as string[]).map((entry) => entry.split(":").map(Number) as [number, number]);
        const rebuilt: number[] = [];
        for (const [run, value] of tokens) {
            for (let i = 0; i < run; i += 1) rebuilt.push(0);
            if (value !== 0) rebuilt.push(value);
        }
        while (rebuilt.length < 64) rebuilt.push(0);
        expect(rebuilt.slice(0, 64)).toEqual(values);
        expect(tokens.every(([run, value]) => run === 0 || value !== 0 || run === 0)).toBe(true);
    });

    it("round-trips with small error at high quality", () => {
        const quality = 90;
        const meta = drain({ block: input.block, quality }).at(-1)!.meta;
        const quant = meta["quantTable"] as number[][];
        const quantized = meta["quantized"] as number[][];
        const dequantized = quantized.map((line, v) => line.map((value, u) => value * quant[v]![u]!));
        const recovered = oracleInverse(dequantized);
        let error = 0;
        for (let y = 0; y < N; y += 1) {
            for (let x = 0; x < N; x += 1) {
                error += Math.abs(recovered[y]![x]! - input.block[y]![x]!);
            }
        }
        expect(error / 64).toBeLessThan(4);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        expect(frames.length).toBeGreaterThan(10);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(64);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.meta["rows"]).toBe(8);
            expect(frame.meta["cols"]).toBe(8);
        });
        const seen = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
