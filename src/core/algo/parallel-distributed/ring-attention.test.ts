/**
 * ring-attention.test.ts - Naive full-attention oracle, ring schedule check,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { ringAttention } from "./ring-attention";
import type { VisualFrame } from "@/types";

interface RingInput {
    devices: number;
    queries: number[][];
    keys: number[][];
    values: number[][];
}

const INPUT = mod.defaultInput as RingInput;

/** Independent textbook softmax attention. */
function naiveAttention(queries: number[][], keys: number[][], values: number[][]): number[][] {
    const dim = queries[0]?.length ?? 0;
    const scale = 1 / Math.sqrt(dim);
    return queries.map((query) => {
        const scores = keys.map((key) => {
            let dot = 0;
            for (let i = 0; i < dim; i += 1) dot += (query[i] ?? 0) * (key[i] ?? 0);
            return dot * scale;
        });
        const max = Math.max(...scores);
        const weights = scores.map((score) => Math.exp(score - max));
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        return Array.from({ length: dim }, (_, j) =>
            weights.reduce((sum, weight, index) => sum + weight * (values[index]?.[j] ?? 0), 0) / total,
        );
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(INPUT.queries.length);
        expect(frame.meta["cols"]).toBe(3);
        expect(frame.entities.length).toBe(INPUT.queries.length * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Ring attention", () => {
    it("matches full attention for several device counts", () => {
        const expected = naiveAttention(INPUT.queries, INPUT.keys, INPUT.values);
        for (const devices of [1, 2, 4]) {
            const actual = ringAttention(INPUT.queries, INPUT.keys, INPUT.values, devices);
            expect(actual.length).toBe(expected.length);
            actual.forEach((row, index) => {
                row.forEach((value, col) => expect(value).toBeCloseTo(expected[index]![col]!, 10));
            });
        }
    });

    it("rotates key blocks so every device sees every block once", () => {
        const frames = [...mod.run(INPUT)];
        const stepFrames = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(stepFrames.length).toBe(INPUT.devices);
        stepFrames.forEach((frame, step) => {
            const held = frame.meta["held"] as number[];
            held.forEach((block, device) => expect(block).toBe((device + step) % INPUT.devices));
        });
        const final = frames[frames.length - 1]!;
        expect(final.meta["exact"]).toBe(true);
        const outputs = final.meta["outputs"] as number[][];
        const expected = naiveAttention(INPUT.queries, INPUT.keys, INPUT.values);
        outputs.forEach((row, index) => {
            row.forEach((value, col) => expect(value).toBeCloseTo(expected[index]![col]!, 10));
        });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(INPUT)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify([...mod.run(INPUT)])).toBe(JSON.stringify([...mod.run(INPUT)]));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
