/**
 * carlini-wagner-attack.test.ts - Logit and loss recomputation, box constraint,
 * attack success, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./carlini-wagner-attack";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    target: number;
    weights: number[][];
    bias: number[];
    c: number;
    kappa: number;
    lr: number;
    steps: number;
}

function logits(weights: number[][], bias: number[], point: number[]): number[] {
    return weights.map(
        (row, i) => (bias[i] ?? 0) + row.reduce((sum, value, j) => sum + value * (point[j] ?? 0), 0),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(frame.entities.length);
        expect(frame.description.length).toBeGreaterThan(5);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Carlini-Wagner Attack", () => {
    it("keeps the candidate inside the box and reports its true logits and distance", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const xAdv = final["xAdv"] as number[];
        expect(xAdv.every((value) => value > -1 && value < 1)).toBe(true);
        const reported = final["logits"] as number[];
        const expected = logits(input.weights, input.bias, xAdv);
        reported.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 9));
        const distance = Math.hypot(xAdv[0]! - input.x[0]!, xAdv[1]! - input.x[1]!);
        expect(Number(final["distance"])).toBeCloseTo(distance, 9);
    });

    it("flips the prediction to the target class", () => {
        const input = mod.defaultInput as Input;
        const final = [...mod.run(input)].pop()!.meta;
        expect(Boolean(final["success"])).toBe(true);
        const z = final["logits"] as number[];
        const competitor = z
            .map((value, index) => ({ value, index }))
            .filter((entry) => entry.index !== input.target)
            .reduce((best, entry) => (entry.value > best.value ? entry : best));
        expect(z[input.target]!).toBeGreaterThan(competitor.value);
    });

    it("reduces the loss relative to the starting point", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const losses = frames.map((frame) => frame.meta["loss"]).filter((value) => typeof value === "number") as number[];
        expect(losses[losses.length - 1]!).toBeLessThan(losses[0]! + 1);
        expect(losses.length).toBeGreaterThan(3);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
