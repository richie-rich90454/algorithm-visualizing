/**
 * grad-cam.test.ts - Finite-difference gradient oracle, heatmap recomputation,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./grad-cam";
import type { VisualFrame } from "@/types";

interface Input {
    featureMaps: number[][];
    classifierWeights: number[][];
    rows: number;
    cols: number;
}

function scoreOf(maps: number[][], weights: number[][]): number {
    let score = 0;
    maps.forEach((map, c) => map.forEach((value, p) => {
        score += value * weights[c]![p]!;
    }));
    return score;
}

function checkFrames(frames: VisualFrame[]): void {
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Grad-CAM", () => {
    const input = mod.defaultInput as Input;

    it("matches a finite-difference gradient of the class score", () => {
        const h = 1e-6;
        input.featureMaps.forEach((map, c) => map.forEach((_value, p) => {
            const plus = input.featureMaps.map((row) => row.slice());
            const minus = input.featureMaps.map((row) => row.slice());
            plus[c]![p] = plus[c]![p]! + h;
            minus[c]![p] = minus[c]![p]! - h;
            const numeric = (scoreOf(plus, input.classifierWeights) - scoreOf(minus, input.classifierWeights)) / (2 * h);
            expect(numeric).toBeCloseTo(input.classifierWeights[c]![p]!, 6);
        }));
    });

    it("recomputes the channel weights and the normalized heatmap", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!.meta;
        const alpha = final["alpha"] as number[];
        input.classifierWeights.forEach((row, c) => {
            const mean = row.reduce((sum, value) => sum + value, 0) / row.length;
            expect(alpha[c]).toBeCloseTo(mean, 12);
        });
        const positions = input.featureMaps[0]!.length;
        const raw = Array.from({ length: positions }, (_v, p) =>
            alpha.reduce((sum, a, c) => sum + a * input.featureMaps[c]![p]!, 0));
        const relu = raw.map((value) => Math.max(0, value));
        const max = Math.max(...relu);
        const min = Math.min(...relu);
        const expected = relu.map((value) => (max - min > 1e-12 ? (value - min) / (max - min) : 0));
        (final["heatmap"] as number[]).forEach((value, p) => {
            expect(value).toBeCloseTo(expected[p]!, 12);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        });
        expect(final["score"]).toBeCloseTo(scoreOf(input.featureMaps, input.classifierWeights), 10);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
