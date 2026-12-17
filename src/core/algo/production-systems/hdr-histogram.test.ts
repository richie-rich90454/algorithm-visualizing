/**
 * hdr-histogram.test.ts - Exact nearest-rank oracle, bucket-range invariants,
 * relative error bound, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hdr-histogram";
import type { VisualFrame } from "@/types";

function rows(meta: VisualFrame["meta"], key: string): number[][] {
    const raw = meta[key];
    return Array.isArray(raw) ? raw.map((row) => (row as number[]).map(Number)) : [];
}

function exactQuantile(sorted: number[], q: number): number {
    const rank = Math.min(sorted.length, Math.max(1, Math.ceil(q * sorted.length)));
    return sorted[rank - 1] ?? 0;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    let previousTotal = 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const buckets = rows(frame.meta, "buckets");
        expect(buckets).toHaveLength(frame.entities.length);
        expect(frame.meta["rows"]).toBe(buckets.length);
        const total = Number(frame.meta["total"]);
        expect(total).toBeGreaterThanOrEqual(previousTotal);
        previousTotal = total;
        const sorted = [...buckets].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
        for (let i = 1; i < sorted.length; i += 1) {
            expect(sorted[i - 1]![4]!).toBeLessThan(sorted[i]![3]!);
        }
    });
}

describe("HdrHistogram", () => {
    it("reports every quantile within the relative error bound", () => {
        const input = mod.defaultInput as { values: number[]; digits: number; quantiles: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const sorted = [...input.values].sort((a, b) => a - b);
        expect(Number(final["total"])).toBe(input.values.length);
        expect(Number(final["min"])).toBe(sorted[0]);
        expect(Number(final["max"])).toBe(sorted[sorted.length - 1]);
        const subBucketCount = Number(final["subBucketCount"]);
        const quantiles = rows(final, "quantiles");
        expect(quantiles).toHaveLength(input.quantiles.length);
        for (const [q, estimate, exact] of quantiles) {
            expect(exact).toBe(exactQuantile(sorted, q!));
            const tolerance = Math.max(1e-9, (exact ?? 0) / (subBucketCount / 2) + 1e-9);
            expect(Math.abs((estimate ?? 0) - (exact ?? 0))).toBeLessThanOrEqual(tolerance);
        }
    });

    it("records every value inside the bucket range it reports", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const value = frame.meta["value"];
            const bucket = frame.meta["bucket"];
            const sub = frame.meta["sub"];
            if (typeof value !== "number" || typeof bucket !== "number" || typeof sub !== "number")
                continue;
            const entry = rows(frame.meta, "buckets").find(
                (row) => row[0] === bucket && row[1] === sub,
            );
            if (!entry) continue;
            expect(value).toBeGreaterThanOrEqual(entry[3]!);
            expect(value).toBeLessThanOrEqual(entry[4]!);
        }
    });

    it("keeps bucket counts summing to the total", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const sum = rows(frame.meta, "buckets").reduce((acc, row) => acc + (row[2] ?? 0), 0);
            expect(sum).toBe(Number(frame.meta["total"]));
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
