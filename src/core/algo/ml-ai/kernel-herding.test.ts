/**
 * kernel-herding.test.ts - Independent greedy replay, exact MMD, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kernel-herding";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    kernelWidth: number;
    selections: number;
}

function kernel(a: number[], b: number[], width: number): number {
    return Math.exp(-(((a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2) / (2 * width * width)));
}

function discrepancy(points: number[][], selected: number[], width: number): number {
    const n = points.length;
    const m = selected.length;
    let targetPair = 0;
    let cross = 0;
    let herdPair = 0;
    for (const a of points) {
        for (const b of points) targetPair += kernel(a, b, width);
        for (const s of selected) cross += kernel(a, points[s]!, width);
    }
    for (const s of selected) for (const t of selected) herdPair += kernel(points[s]!, points[t]!, width);
    return targetPair / (n * n) - (2 * cross) / (n * m) + herdPair / (m * m);
}

function reference(input: Input): number[] {
    const { points, kernelWidth: width } = input;
    const n = points.length;
    const mean = points.map((point) => points.reduce((sum, other) => sum + kernel(point, other, width), 0) / n);
    const selected: number[] = [];
    for (let t = 0; t < input.selections; t += 1) {
        const size = selected.length + 1;
        let best = -1;
        let bestScore = Number.NEGATIVE_INFINITY;
        for (let index = 0; index < n; index += 1) {
            if (selected.includes(index)) continue;
            const pair = selected.reduce((sum, s) => sum + kernel(points[index]!, points[s]!, width), 0);
            const score = (2 * mean[index]!) / size - (2 * pair + 1) / (size * size);
            if (score > bestScore) {
                bestScore = score;
                best = index;
            }
        }
        selected.push(best);
    }
    return selected;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(1 + 4 * 5 + 1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Kernel Herding", () => {
    it("matches an independent greedy selection", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["selected"]).toEqual(reference(input));
    });

    it("reports the exact squared discrepancy", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        const selected = meta?.["selected"] as number[];
        expect(Number(meta?.["discrepancy"])).toBeCloseTo(discrepancy(input.points, selected, input.kernelWidth), 10);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a[a.length - 1]?.meta).toEqual(b[b.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(22);
        expect(generator.next().done).toBe(true);
    });
});
