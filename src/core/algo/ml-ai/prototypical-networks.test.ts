/**
 * prototypical-networks.test.ts - Finite-difference gradient check,
 * prototype and softmax properties, loss descent, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { evaluate } from "./prototypical-networks";
import type { VisualFrame } from "@/types";

interface ProtoInput {
    support: number[][];
    supportLabels: number[];
    query: number[][];
    queryLabels: number[];
    learningRate: number;
    steps: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Prototypical Networks", () => {
    const input = mod.defaultInput as ProtoInput;
    const classCount = 2;

    it("matches finite differences for every embedding gradient", () => {
        const h = 1e-6;
        const support = input.support.map((row) => row.slice());
        const query = input.query.map((row) => row.slice());
        const base = evaluate(support, input.supportLabels, query, input.queryLabels, classCount);
        for (let s = 0; s < support.length; s += 1) {
            for (let dim = 0; dim < 2; dim += 1) {
                const plus = support.map((row) => row.slice());
                const minus = support.map((row) => row.slice());
                plus[s]![dim]! += h;
                minus[s]![dim]! -= h;
                const numeric =
                    (evaluate(plus, input.supportLabels, query, input.queryLabels, classCount)
                        .loss -
                        evaluate(minus, input.supportLabels, query, input.queryLabels, classCount)
                            .loss) /
                    (2 * h);
                expect(base.gradSupport[s]![dim]!).toBeCloseTo(numeric, 5);
            }
        }
        for (let q = 0; q < query.length; q += 1) {
            for (let dim = 0; dim < 2; dim += 1) {
                const plus = query.map((row) => row.slice());
                const minus = query.map((row) => row.slice());
                plus[q]![dim]! += h;
                minus[q]![dim]! -= h;
                const numeric =
                    (evaluate(support, input.supportLabels, plus, input.queryLabels, classCount)
                        .loss -
                        evaluate(support, input.supportLabels, minus, input.queryLabels, classCount)
                            .loss) /
                    (2 * h);
                expect(base.gradQuery[q]![dim]!).toBeCloseTo(numeric, 5);
            }
        }
    });

    it("keeps prototypes at class means and probabilities normalized", () => {
        const state = evaluate(
            input.support,
            input.supportLabels,
            input.query,
            input.queryLabels,
            classCount,
        );
        for (let k = 0; k < classCount; k += 1) {
            const members = input.support.filter((_row, index) => input.supportLabels[index] === k);
            for (let dim = 0; dim < 2; dim += 1) {
                const mean = members.reduce((total, row) => total + row[dim]!, 0) / members.length;
                expect(state.prototypes[k]![dim]!).toBeCloseTo(mean, 12);
            }
        }
        for (const row of state.probabilities) {
            expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        }
        expect(state.loss).toBeGreaterThan(0);
    });

    it("decreases the loss during training", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const losses = frames
            .filter((f) => typeof f.meta["loss"] === "number")
            .map((f) => Number(f.meta["loss"]));
        expect(losses.length).toBeGreaterThan(3);
        expect(losses.at(-1)!).toBeLessThan(losses[0]!);
        for (let i = 1; i < losses.length; i += 1) {
            expect(losses[i]!).toBeLessThanOrEqual(losses[i - 1]! + 1e-12);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
