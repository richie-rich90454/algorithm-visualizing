/**
 * histogram-cardinality-estimation.test.ts - Independent integer-enumeration
 * oracle, bucket partition, boundary predicates, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./histogram-cardinality-estimation";

interface Input {
    values: number[];
    buckets: number;
    low: number;
    high: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface OracleResult {
    counts: number[];
    sizes: number[];
    estimate: number;
    exact: number;
}

/** Enumerates every integer in the domain and walks the query range one by one. */
function oracle({ values, buckets, low, high }: Input): OracleResult {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const width = (max - min + 1) / buckets;
    const index = (value: number): number =>
        Math.max(0, Math.min(buckets - 1, Math.floor((value - min) / width)));
    const counts = new Array<number>(buckets).fill(0);
    for (const value of values) counts[index(value)] = (counts[index(value)] ?? 0) + 1;
    const members: number[][] = Array.from({ length: buckets }, () => []);
    for (let value = min; value <= max; value += 1) members[index(value)]?.push(value);
    let estimate = 0;
    for (let value = low; value <= high; value += 1) {
        if (value < min || value > max) continue;
        const bucket = index(value);
        const size = members[bucket]?.length ?? 0;
        if (size > 0) estimate += (counts[bucket] ?? 0) / size;
    }
    return {
        counts,
        sizes: members.map((list) => list.length),
        estimate: Math.max(0, Math.min(values.length, estimate)),
        exact: values.filter((value) => value >= low && value <= high).length,
    };
}

describe("Histogram Cardinality Estimation", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent integer-enumeration oracle", () => {
        const expected = oracle(input);
        const last = collect().at(-1)!;
        expect(last.meta["counts"]).toEqual(expected.counts);
        expect(last.meta["sizes"]).toEqual(expected.sizes);
        expect(last.meta["estimate"] as number).toBeCloseTo(expected.estimate, 9);
        expect(last.meta["exact"]).toBe(expected.exact);
    });

    it("partitions the values across the buckets", () => {
        const last = collect().at(-1)!;
        const counts = last.meta["counts"] as number[];
        expect(counts.reduce((sum, count) => sum + count, 0)).toBe(input.values.length);
        expect(counts.every((count) => count >= 0)).toBe(true);
    });

    it("is exact at the boundaries of the domain", () => {
        const min = Math.min(...input.values);
        const max = Math.max(...input.values);
        const full = collect({ ...input, low: min, high: max }).at(-1)!;
        expect(full.meta["estimate"] as number).toBeCloseTo(input.values.length, 9);
        const outside = collect({ ...input, low: max + 10, high: max + 20 }).at(-1)!;
        expect(outside.meta["estimate"]).toBe(0);
        expect(outside.meta["exact"]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect();
        const code = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities).toHaveLength(input.buckets);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(code.length);
            used.add(frame.codeLineNumber as number);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
