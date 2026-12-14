/**
 * soft-decision-tree.test.ts - Independent forward-pass check, loss descent,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./soft-decision-tree";
import type { VisualFrame } from "@/types";

interface Params {
    w: number[][];
    b: number[];
    theta: number[][];
}

interface Input {
    points: Array<[number, number]>;
    labels: number[];
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function softmax(logits: number[]): number[] {
    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Recompute the batch cross-entropy from the stored parameters. */
function crossEntropy(params: Params, points: Array<[number, number]>, labels: number[], tau: number): number {
    let loss = 0;
    for (let i = 0; i < points.length; i += 1) {
        const x = points[i]!;
        const g = params.w.map((row, node) => sigmoid((row[0]! * x[0] + row[1]! * x[1] + params.b[node]!) / tau));
        const paths = [g[0]! * g[1]!, g[0]! * (1 - g[1]!), (1 - g[0]!) * g[2]!, (1 - g[0]!) * (1 - g[2]!)];
        expect(paths.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
        const leaves = params.theta.map((row) => softmax(row));
        const prediction = [0, 0];
        for (let leaf = 0; leaf < 4; leaf += 1) {
            prediction[0] = prediction[0]! + paths[leaf]! * leaves[leaf]![0]!;
            prediction[1] = prediction[1]! + paths[leaf]! * leaves[leaf]![1]!;
        }
        expect(prediction[0]! + prediction[1]!).toBeCloseTo(1, 12);
        loss -= Math.log(Math.max(1e-12, prediction[labels[i]!]!));
    }
    return loss / points.length;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(7);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Soft Decision Tree", () => {
    it("reports a loss that matches an independent forward pass", () => {
        const input = mod.defaultInput as Input & { epochs: number; learningRate: number; seed: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        for (const frame of frames) {
            const params = frame.meta["params"] as unknown as Params;
            const tau = Number(frame.meta["tau"]);
            const expected = crossEntropy(params, input.points, input.labels, tau);
            expect(Number(frame.meta["loss"])).toBeCloseTo(expected, 10);
        }
    });

    it("reduces the loss from the first epoch to the last", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const initial = Number(frames[1]?.meta["loss"]);
        const final = Number(frames[frames.length - 1]?.meta["loss"]);
        expect(final).toBeLessThan(initial);
    });

    it("is deterministic for a fixed seed", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["params"]).toEqual(b[b.length - 1]?.meta["params"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
