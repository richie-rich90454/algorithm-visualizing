/**
 * cut-sparsifier.test.ts – Cut-preservation oracle and shape tests.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import cutSparsifier from "./cut-sparsifier";

interface SparsifierInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    seed?: number;
    constant?: number;
}

function collectFrames(input: SparsifierInput): VisualFrame[] {
    return [...cutSparsifier.run(input)];
}

describe("CutSparsifier", () => {
    const inputs: SparsifierInput[] = [
        cutSparsifier.defaultInput as SparsifierInput,
        {
            vertices: ["P", "Q", "R", "S"],
            edges: [
                ["P", "Q", 3],
                ["Q", "R", 2],
                ["R", "S", 4],
                ["S", "P", 1],
                ["P", "R", 2],
            ],
            seed: 77,
            constant: 4,
        },
    ];

    it("computes connectivities, probabilities, and preserves every cut", () => {
        for (const input of inputs) {
            const n = input.vertices.length;
            const index = new Map(input.vertices.map((vertex, i) => [vertex, i]));
            const frames = collectFrames(input);
            const last = frames[frames.length - 1];
            const connectivity = last?.meta.connectivity as number[];
            const probabilities = last?.meta.probabilities as number[];
            const kept = last?.meta.kept as Array<[number, number]>;
            const constant = last?.meta.constant as number;
            const keptWeight = new Map(kept);

            // Independent connectivity: brute-force minimum cut per edge.
            const masks: number[] = [];
            for (let mask = 1; mask < 1 << n; mask += 1) {
                if (mask & 1) {
                    masks.push(mask);
                }
            }
            const crosses = (mask: number, u: string, v: string): boolean =>
                ((mask >> (index.get(u) as number)) & 1) !==
                ((mask >> (index.get(v) as number)) & 1);
            input.edges.forEach(([u, v, w], i) => {
                let best = Infinity;
                for (const mask of masks) {
                    if (!crosses(mask, u, v)) {
                        continue;
                    }
                    let cut = 0;
                    for (const [a, b, weight] of input.edges) {
                        if (crosses(mask, a, b)) {
                            cut += weight;
                        }
                    }
                    best = Math.min(best, cut);
                }
                expect(connectivity[i]).toBe(Math.max(1, best));
                expect(probabilities[i]).toBeCloseTo(Math.min(1, (constant * Math.log(n)) / Math.max(1, best)), 12);
                void w;
            });

            // Every cut keeps its mean and stays within five standard deviations.
            for (const mask of masks) {
                let expected = 0;
                let variance = 0;
                let realized = 0;
                input.edges.forEach(([u, v, w], i) => {
                    if (!crosses(mask, u, v)) {
                        return;
                    }
                    const probability = probabilities[i] as number;
                    expected += w;
                    variance += (w * w * (1 - probability)) / probability;
                    realized += keptWeight.get(i) ?? 0;
                });
                expect(Math.abs(realized - expected)).toBeLessThanOrEqual(
                    5 * Math.sqrt(variance) + 1e-9,
                );
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collectFrames(inputs[0] as SparsifierInput);
        const pseudocodeLength = cutSparsifier.pseudocode?.length ?? 0;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(cutSparsifier.visualType);
            expect(typeof frame.codeLineNumber).toBe("number");
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(pseudocodeLength);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            Array.from({ length: pseudocodeLength }, (_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const first = collectFrames(inputs[0] as SparsifierInput);
        const second = collectFrames(inputs[0] as SparsifierInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
