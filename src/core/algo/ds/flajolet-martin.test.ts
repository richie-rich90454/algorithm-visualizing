/**
 * flajolet-martin.test.ts – Companion test for the Flajolet-Martin sketch.
 */

import { describe, expect, it } from "vitest";
import mod from "./flajolet-martin";

const PHI = 0.77351;

interface FmInput {
    items: string[];
    buckets: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function fnv1a(text: string): number {
    let hash = 0x811c9dc5;
    for (const character of text) {
        hash ^= character.codePointAt(0) ?? 0;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function trailingZeros(value: number): number {
    let bits = value >>> 0;
    let zeros = 0;
    while (zeros < 32 && (bits & 1) === 0) {
        zeros += 1;
        bits >>>= 1;
    }
    return zeros;
}

function lowestZeroBit(bitmap: number): number {
    let bits = bitmap >>> 0;
    let position = 0;
    while (position < 32 && (bits & 1) === 1) {
        position += 1;
        bits >>>= 1;
    }
    return position;
}

function oracle(input: FmInput) {
    const bitmaps = new Array<number>(input.buckets).fill(0);
    for (const item of input.items) {
        const hash = fnv1a(item);
        const bucket = hash % input.buckets;
        const remaining = Math.floor(hash / input.buckets) >>> 0;
        const rank = trailingZeros(remaining);
        bitmaps[bucket] = ((bitmaps[bucket] ?? 0) | (1 << Math.min(rank, 31))) >>> 0;
    }
    const ranks = bitmaps.map((bitmap) => lowestZeroBit(bitmap));
    const estimate = Math.round(ranks.reduce((sum, rank) => sum + 2 ** rank, 0) / PHI);
    return { ranks, estimate };
}

describe("Flajolet-Martin Sketch", () => {
    it("declares complete metadata and education", () => {
        expect(mod.id).toBe("flajolet-martin");
        expect(mod.category).toBe("data-structures");
        expect(mod.pseudocode?.length).toBeGreaterThanOrEqual(5);
        expect(mod.pseudocode?.length).toBeLessThanOrEqual(12);
        const education = mod.education;
        expect(education?.intuition.length).toBeGreaterThan(0);
        expect(education?.invariants.length).toBeGreaterThan(0);
        expect(education?.correctness.length).toBeGreaterThan(0);
        expect(education?.complexityRationale.length).toBeGreaterThan(0);
        expect(education?.uses.length).toBeGreaterThan(0);
        expect(education?.references.length).toBeGreaterThan(0);
        expect(education?.workedExample.length).toBeGreaterThan(0);
    });

    it("emits well-formed frames that terminate", () => {
        const input = mod.defaultInput as FmInput;
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.buckets);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent bitmap oracle", () => {
        const input = mod.defaultInput as FmInput;
        const expected = oracle(input);
        const frames = collect(input);
        const rankFrame = frames.find((frame) => frame.meta.rValues !== undefined);
        const last = frames[frames.length - 1];
        expect(rankFrame?.meta.rValues).toBe(expected.ranks.join(","));
        expect(last?.meta.estimate).toBe(expected.estimate);
    });

    it("estimates the distinct count within a broad factor", () => {
        const input = mod.defaultInput as FmInput;
        const distinct = new Set(input.items).size;
        const frames = collect(input);
        const estimate = Number(frames[frames.length - 1]?.meta.estimate ?? 0);
        expect(estimate).toBeGreaterThanOrEqual(distinct / 4);
        expect(estimate).toBeLessThanOrEqual(distinct * 4);
    });

    it("is deterministic", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
    });
});
