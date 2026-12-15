/**
 * routing-transformer.test.ts - Independent k-means, sparse attention, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./routing-transformer";
import type { VisualFrame } from "@/types";

interface Input {
    values: number[];
    clusters: number;
    seed: number;
    maxIterations: number;
}

function referenceRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function referenceKMeans(values: number[], clusters: number, seed: number, maxIterations: number) {
    const n = values.length;
    const k = Math.max(1, Math.min(clusters, n));
    const order = Array.from({ length: n }, (_, i) => i);
    const rng = referenceRng(seed);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i]!;
        order[i] = order[j]!;
        order[j] = tmp;
    }
    let centroids = order.slice(0, k).map((index) => values[index]!);
    let assignments = new Array<number>(n).fill(-1);
    for (let iter = 0; iter < maxIterations; iter += 1) {
        const next = values.map((value) => {
            let best = 0;
            let bestDistance = Infinity;
            centroids.forEach((centroid, ci) => {
                const distance = Math.abs(value - centroid);
                if (distance < bestDistance - 1e-12) {
                    bestDistance = distance;
                    best = ci;
                }
            });
            return best;
        });
        const changed = next.some((cluster, index) => cluster !== assignments[index]);
        assignments = next;
        const sums = centroids.map(() => 0);
        const counts = centroids.map(() => 0);
        assignments.forEach((cluster, index) => {
            sums[cluster] = (sums[cluster] ?? 0) + values[index]!;
            counts[cluster] = (counts[cluster] ?? 0) + 1;
        });
        centroids = centroids.map((centroid, ci) =>
            counts[ci]! > 0 ? sums[ci]! / counts[ci]! : centroid,
        );
        if (!changed) {
            break;
        }
    }
    return { centroids, assignments };
}

function referenceAttention(values: number[], assignments: number[]) {
    const n = values.length;
    const weights: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const outputs = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        const members: number[] = [];
        for (let j = 0; j < n; j += 1) {
            if (assignments[j] === assignments[i]) {
                members.push(j);
            }
        }
        const scores = members.map((j) => -Math.abs(values[i]! - values[j]!));
        const max = Math.max(...scores);
        const exps = scores.map((score) => Math.exp(score - max));
        const total = exps.reduce((sum, value) => sum + value, 0);
        members.forEach((j, index) => {
            const weight = exps[index]! / total;
            weights[i]![j] = weight;
            outputs[i] = outputs[i]! + weight * values[j]!;
        });
    }
    return { weights, outputs };
}

function checkFrames(frames: VisualFrame[], tokens: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(tokens);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Routing transformer", () => {
    it("matches independent k-means and sparse attention", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.values.length);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = referenceKMeans(input.values, input.clusters, input.seed, input.maxIterations);
        expect(finalMeta?.["assignments"]).toEqual(expected.assignments);
        (finalMeta?.["centroids"] as number[]).forEach((value, index) => {
            expect(value).toBeCloseTo(expected.centroids[index]!, 12);
        });
        const attention = referenceAttention(input.values, expected.assignments);
        (finalMeta?.["outputs"] as number[]).forEach((value, index) => {
            expect(value).toBeCloseTo(attention.outputs[index]!, 12);
        });
        const weights = finalMeta?.["weights"] as number[][];
        weights.forEach((row, i) => {
            const total = row.reduce((sum, value) => sum + value, 0);
            expect(total).toBeCloseTo(1, 10);
            row.forEach((weight, j) => {
                if (weight > 0) {
                    expect(expected.assignments[j]).toBe(expected.assignments[i]);
                }
            });
        });
    });

    it("covers every pseudocode line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(lines.has(i)).toBe(true);
        }
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
