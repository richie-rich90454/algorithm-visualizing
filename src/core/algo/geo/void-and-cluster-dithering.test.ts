/** void-and-cluster-dithering.test.ts - Permutation, blue-noise energy, determinism, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./void-and-cluster-dithering";

const W = 8;
const H = 8;
const N = W * H;

function framesFor(seed: number) {
    const frames = [];
    for (const frame of mod.run({ seed })) frames.push(frame);
    return frames;
}

function ranksFor(seed: number): number[] {
    const frames = framesFor(seed);
    return frames[frames.length - 1]!.meta.ranks as number[];
}

/** Gaussian-filtered energy of a binary pattern, implemented independently. */
function filtered(pattern: number[]): number[] {
    const sigma = 1.5;
    const radius = 3;
    const out = new Array<number>(N).fill(0);
    for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
            let sum = 0;
            for (let dy = -radius; dy <= radius; dy += 1) {
                for (let dx = -radius; dx <= radius; dx += 1) {
                    const nx = (x + dx + W) % W;
                    const ny = (y + dy + H) % H;
                    if (pattern[ny * W + nx]) sum += Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
                }
            }
            out[y * W + x] = sum;
        }
    }
    return out;
}

function variance(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
}

function lcg(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

describe("Void-and-Cluster Dithering", () => {
    it("produces a permutation of ranks and exact threshold counts", () => {
        const ranks = ranksFor(7);
        expect([...ranks].sort((a, b) => a - b)).toEqual(Array.from({ length: N }, (_, i) => i));
        for (const t of [0, 8, 16, 32, 48, 56, 64]) {
            expect(ranks.filter((r) => r < t).length).toBe(t);
        }
    });

    it("has lower low-frequency energy than random patterns at quarter density", () => {
        const ranks = ranksFor(7);
        const density = N / 4;
        const pattern = ranks.map((r) => (r < density ? 1 : 0));
        const vcVariance = variance(filtered(pattern));
        const rand = lcg(99);
        let randomTotal = 0;
        for (let trial = 0; trial < 20; trial += 1) {
            const indices = Array.from({ length: N }, (_, i) => i);
            for (let i = N - 1; i > 0; i -= 1) {
                const j = Math.floor(rand() * (i + 1));
                [indices[i], indices[j]] = [indices[j]!, indices[i]!];
            }
            const randomPattern = new Array<number>(N).fill(0);
            for (let i = 0; i < density; i += 1) randomPattern[indices[i]!] = 1;
            randomTotal += variance(filtered(randomPattern));
        }
        expect(vcVariance).toBeLessThan((randomTotal / 20) * 0.6);
    });

    it("is deterministic for the same seed", () => {
        expect(ranksFor(7)).toEqual(ranksFor(7));
        expect(ranksFor(7)).not.toEqual(ranksFor(8));
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = framesFor(7);
        expect(frames.length).toBeGreaterThan(20);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBe(N);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });
});
