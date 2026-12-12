/**
 * interlace-polynomial.test.ts – Property checks for the interlace polynomial.
 *
 * The oracle computes GF(2) rank by enumerating the row span, which is a
 * different method from the module's Gaussian elimination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import interlace from "./interlace-polynomial";

const input = interlace.defaultInput as { graph: Record<string, string[]> };

function labelsOf(graph: Record<string, string[]>): string[] {
    return [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
}

function rankBySpan(rows: number[]): number {
    let span = [0];
    for (const row of rows) {
        const next: number[] = [];
        for (const value of span) {
            next.push(value, value ^ row);
        }
        span = next;
    }
    return Math.round(Math.log2(new Set(span).size));
}

function oracle(): { counts: number[]; coefficients: number[] } {
    const labels = labelsOf(input.graph);
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const matrix = new Array<number>(n).fill(0);
    for (const [u, raw] of Object.entries(input.graph)) {
        for (const v of raw) {
            const i = index.get(u);
            const j = index.get(v);
            if (i !== undefined && j !== undefined && i !== j) {
                matrix[i] = (matrix[i] ?? 0) | (1 << j);
                matrix[j] = (matrix[j] ?? 0) | (1 << i);
            }
        }
    }
    const counts = new Array<number>(n + 1).fill(0);
    for (let subset = 0; subset < 1 << n; subset += 1) {
        const local = labels
            .map((label, i) => ({ label, i }))
            .filter(({ i }) => ((subset >> i) & 1) === 1);
        const rows = local.map(({ i }) => {
            let bits = 0;
            local.forEach(({ i: j }, col) => {
                if (((matrix[i] ?? 0) >> j) & 1) {
                    bits |= 1 << col;
                }
            });
            return bits;
        });
        const rank = rankBySpan(rows);
        counts[local.length - rank] = (counts[local.length - rank] ?? 0) + 1;
    }
    const coefficients = new Array<number>(n + 1).fill(0);
    const choose = (a: number, b: number): number => {
        let value = 1;
        for (let i = 0; i < b; i += 1) {
            value = (value * (a - i)) / (i + 1);
        }
        return Math.round(value);
    };
    counts.forEach((count, k) => {
        for (let j = 0; j <= k; j += 1) {
            coefficients[j] =
                (coefficients[j] ?? 0) + count * choose(k, j) * ((k - j) % 2 === 0 ? 1 : -1);
        }
    });
    let degree = n;
    while (degree > 0 && (coefficients[degree] ?? 0) === 0) {
        degree -= 1;
    }
    return { counts, coefficients: coefficients.slice(0, degree + 1) };
}

function collect(custom: unknown = input): VisualFrame[] {
    return [...interlace.run(custom)];
}

describe("Interlace Polynomial", () => {
    it("matches the independent span-based oracle", () => {
        const frames = collect();
        const expected = oracle();
        const last = frames.at(-1);
        expect(last?.meta.coefficients).toEqual(expected.coefficients);
        expect(last?.meta.counts).toEqual(expected.counts);
    });

    it("satisfies q(2) = 2^n", () => {
        const frames = collect();
        const coefficients = (frames.at(-1)?.meta.coefficients as number[]) ?? [];
        const n = labelsOf(input.graph).length;
        const atTwo = coefficients.reduce(
            (total, coefficient, degree) => total + coefficient * 2 ** degree,
            0,
        );
        expect(atTwo).toBe(2 ** n);
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(interlace.pseudocode?.length ?? 0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(new Set(frames.map((frame) => frame.codeLineNumber))).toEqual(
            new Set((interlace.pseudocode ?? []).map((_, i) => i)),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect();
        expect(frames.length).toBeLessThan(2000);
        expect(JSON.stringify(frames)).toBe(JSON.stringify(collect()));
    });
});
