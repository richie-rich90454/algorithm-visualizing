/**
 * spectral-sparsifier.test.ts – Audits every cut of the sparsifier against the
 * original graph.
 */

import { describe, expect, it } from "vitest";
import spectralSparsifier from "./spectral-sparsifier";
import type { VisualFrame } from "@/types";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    epsilon: number;
}

function collect(input: unknown = spectralSparsifier.defaultInput): VisualFrame[] {
    return [...spectralSparsifier.run(input)];
}

function cutWeights(vertices: string[], edges: Array<[string, string, number]>, weights: number[]): Array<[number, number]> {
    const n = vertices.length;
    const result: Array<[number, number]> = [];
    for (let mask = 1; mask < 1 << (n - 1); mask += 1) {
        let original = 0;
        let sparse = 0;
        edges.forEach(([u, v, w], index) => {
            const a = vertices.indexOf(u);
            const b = vertices.indexOf(v);
            const inA = a === 0 ? true : ((mask >> (a - 1)) & 1) === 1;
            const inB = b === 0 ? true : ((mask >> (b - 1)) & 1) === 1;
            if (inA !== inB) {
                original += w;
                sparse += weights[index] ?? 0;
            }
        });
        if (original > 0) {
            result.push([original, sparse]);
        }
    }
    return result;
}

describe("SpectralSparsifier", () => {
    const frames = collect();
    const task = spectralSparsifier.defaultInput as Task;
    const last = frames[frames.length - 1] as VisualFrame;
    const weights = String(last.meta.sparsifiedWeights).split(",").map(Number);

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(spectralSparsifier.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (spectralSparsifier.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("preserves every cut within 1 ± epsilon", () => {
        expect(weights.length).toBe(task.edges.length);
        const cuts = cutWeights(task.vertices, task.edges, weights);
        expect(cuts.length).toBeGreaterThan(0);
        for (const [original, sparse] of cuts) {
            const ratio = sparse / original;
            expect(ratio).toBeGreaterThanOrEqual(1 - task.epsilon - 1e-9);
            expect(ratio).toBeLessThanOrEqual(1 + task.epsilon + 1e-9);
        }
    });

    it("keeps the total weight in expectation", () => {
        const original = task.edges.reduce((sum, [, , w]) => sum + w, 0);
        const sparse = weights.reduce((sum, w) => sum + w, 0);
        expect(Math.abs(sparse - original) / original).toBeLessThan(0.25);
        expect(Number(last.meta.kept)).toBeGreaterThan(0);
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
