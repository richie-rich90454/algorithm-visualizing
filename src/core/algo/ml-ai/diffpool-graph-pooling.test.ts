/**
 * diffpool-graph-pooling.test.ts - Independent matrix oracle for every pooling layer.
 */

import { describe, expect, it } from "vitest";
import mod from "./diffpool-graph-pooling";
import type { VisualFrame } from "@/types";

interface Input {
    features: number[];
    edges: [number, number][];
    clusters: number[];
}

function softmax(row: number[]): number[] {
    const max = Math.max(...row);
    const exps = row.map((value) => Math.exp(value - max));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((value) => value / total);
}

/** Independent layer-by-layer recomputation of DiffPool. */
function reference(input: Input) {
    let x = [...input.features];
    let A: number[][] = input.features.map((_v, i) => input.features.map((_w, j) => (input.edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i)) ? 1 : 0)));
    const layers: { S: number[][]; Xp: number[]; Ap: number[][]; link: number; entropy: number }[] = [];
    for (const rawK of input.clusters) {
        const n = x.length;
        const k = Math.max(1, Math.min(rawK, n));
        const degree = A.map((row) => row.reduce((a, b) => a + b, 0));
        const logits = x.map((value, i) => {
            const neighborMean = degree[i]! > 0 ? A[i]!.reduce((s, w, j) => s + w * (x[j] ?? 0), 0) / degree[i]! : 0;
            const signal = value + 0.5 * neighborMean;
            return Array.from({ length: k }, (_v, j) => signal * (k === 1 ? 0 : -1 + (2 * j) / (k - 1)));
        });
        const S = logits.map(softmax);
        const Xp = Array.from({ length: k }, (_v, j) => x.reduce((s, value, i) => s + (S[i]?.[j] ?? 0) * value, 0));
        const Ap = Array.from({ length: k }, (_v, j) =>
            Array.from({ length: k }, (_w, l) => {
                let sum = 0;
                for (let i = 0; i < n; i += 1) {
                    for (let m = 0; m < n; m += 1) {
                        sum += (S[i]?.[j] ?? 0) * (A[i]?.[m] ?? 0) * (S[m]?.[l] ?? 0);
                    }
                }
                return sum;
            }),
        );
        let link = 0;
        for (let i = 0; i < n; i += 1) {
            for (let m = 0; m < n; m += 1) {
                const dot = S[i]!.reduce((s, value, j) => s + value * (S[m]?.[j] ?? 0), 0);
                link += ((A[i]?.[m] ?? 0) - dot) ** 2;
            }
        }
        link /= n * n;
        let entropy = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < k; j += 1) {
                const value = S[i]?.[j] ?? 0;
                entropy -= value * Math.log(value + 1e-12);
            }
        }
        entropy /= n;
        layers.push({ S, Xp, Ap, link, entropy });
        x = Xp;
        A = Ap;
    }
    return { layers, finalFeatures: x };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        seen.add(frame.codeLineNumber ?? 0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("DiffPool Graph Pooling", () => {
    it("matches the independent pooling matrices and losses", () => {
        for (const input of [
            mod.defaultInput as Input,
            { features: [1, 1, 1, 1], edges: [[0, 1], [1, 2], [2, 3], [3, 0]] as [number, number][], clusters: [2] },
            { features: [0.5, -0.5, 1.5], edges: [[0, 1], [1, 2]] as [number, number][], clusters: [2, 1] },
        ]) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const ref = reference(input);
            for (let layer = 0; layer < ref.layers.length; layer += 1) {
                const expected = ref.layers[layer]!;
                const ofLayer = (line: number) => frames.filter((frame) => frame.codeLineNumber === line && Number(frame.meta["layer"]) === layer);
                const assignFrames = ofLayer(3);
                const lastAssignment = assignFrames[assignFrames.length - 1]?.meta["assignment"] as number[][];
                lastAssignment.forEach((row, i) => {
                    expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
                    row.forEach((value, j) => expect(value).toBeCloseTo(expected.S[i]?.[j] ?? 0, 10));
                });
                const xp = ofLayer(4)[0]?.meta["pooledFeatures"] as number[];
                xp.forEach((value, j) => expect(value).toBeCloseTo(expected.Xp[j] ?? 0, 10));
                const ap = ofLayer(5)[0]?.meta["pooledAdjacency"] as number[][];
                ap.forEach((row, j) => {
                    row.forEach((value, l) => {
                        expect(value).toBeCloseTo(expected.Ap[j]?.[l] ?? 0, 10);
                        expect(value).toBeCloseTo(ap[l]?.[j] ?? 0, 12);
                    });
                });
                expect(Number(ofLayer(6)[0]?.meta["linkLoss"])).toBeCloseTo(expected.link, 10);
                expect(Number(ofLayer(7)[0]?.meta["entropy"])).toBeCloseTo(expected.entropy, 10);
            }
            const final = frames[frames.length - 1]?.meta["features"] as number[];
            final.forEach((value, i) => expect(value).toBeCloseTo(ref.finalFeatures[i] ?? 0, 10));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        checkFrames([...generator]);
        expect(generator.next().done).toBe(true);
    });
});
