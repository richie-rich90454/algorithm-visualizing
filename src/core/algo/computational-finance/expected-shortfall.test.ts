/**
 * expected-shortfall.test.ts - Independent quantile and tail-mean oracle,
 * coherence properties, edge cases, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./expected-shortfall";
import type { VisualFrame } from "@/types";

interface Input {
    losses: number[];
    confidence: number;
}

const input = mod.defaultInput as Input;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** Independent oracle: sort, take the quantile index, average the suffix. */
function oracle(losses: number[], confidence: number): { index: number; varValue: number; tail: number[]; es: number } {
    const sorted = [...losses].sort((a, b) => a - b);
    const n = sorted.length;
    const index = Math.max(0, Math.min(n - 1, Math.ceil(confidence * n) - 1));
    const tail = sorted.slice(index);
    const es = tail.reduce((sum, value) => sum + value, 0) / tail.length;
    return { index, varValue: sorted[index] as number, tail, es };
}

describe("Expected shortfall", () => {
    it("matches the independent quantile and tail-mean oracle", () => {
        const expected = oracle(input.losses, input.confidence);
        const last = framesOf().at(-1)!;
        expect(last.meta["index"]).toBe(expected.index);
        expect(last.meta["var"] as number).toBeCloseTo(expected.varValue, 6);
        expect(last.meta["tail"]).toEqual(expected.tail);
        expect(last.meta["es"] as number).toBeCloseTo(expected.es, 6);
    });

    it("never reports ES below VaR", () => {
        for (const confidence of [0.5, 0.8, 0.9, 0.95, 0.99]) {
            const last = framesOf({ ...input, confidence }).at(-1)!;
            expect(last.meta["es"] as number).toBeGreaterThanOrEqual(last.meta["var"] as number);
        }
    });

    it("puts the VaR value and the worst losses in the tail", () => {
        const last = framesOf().at(-1)!;
        const tail = last.meta["tail"] as number[];
        const sorted = last.meta["sorted"] as number[];
        expect(tail[0]).toBe(last.meta["var"]);
        expect(tail).toEqual(sorted.slice(-tail.length));
    });

    it("returns the single loss for both measures when n = 1", () => {
        const last = framesOf({ losses: [7], confidence: 0.95 }).at(-1)!;
        expect(last.meta["var"]).toBe(7);
        expect(last.meta["es"]).toBe(7);
    });

    it("emits well-formed array frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.losses.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_unused, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
