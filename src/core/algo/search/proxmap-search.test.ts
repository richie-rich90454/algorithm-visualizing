/**
 * proxmap-search.test.ts – Oracle, shape, termination and determinism checks
 * for Proxmap Search.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./proxmap-search";

const ARRAY = [12, 4, 20, 7, 15, 3, 18, 9, 25, 11];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function bucketOf(key: number, array: number[]): number {
    const n = array.length;
    const min = Math.min(...array);
    const max = Math.max(...array);
    const span = max - min || 1;
    return Math.max(0, Math.min(n - 1, Math.floor(((n - 1) * (key - min)) / span)));
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("Proxmap Search", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(4);
        checkShape(frames);
    });

    it("agrees with a linear-scan oracle for present and absent targets", () => {
        for (const target of [18, 13, 12, 25, 99, -4, 3, 11]) {
            const frames = collect({ array: ARRAY, target });
            const last = frames[frames.length - 1];
            expect(last?.meta["found"]).toBe(ARRAY.includes(target));
            if (ARRAY.includes(target)) {
                const position = last?.meta["foundIndex"] as number;
                expect(frames[frames.length - 1]?.entities[position]?.value).toBe(target);
            } else {
                expect(last?.meta["foundIndex"]).toBe(-1);
            }
        }
    });

    it("preserves the keys and their independently computed buckets", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const values = last?.entities.map((entity) => entity.value as number) ?? [];
        expect([...values].sort((a, b) => a - b)).toEqual([...ARRAY].sort((a, b) => a - b));

        const bucketByPosition = (last?.entities ?? []).map(
            (entity) => entity.metadata["bucket"] as number,
        );
        const expected = values.map((value) => bucketOf(value, ARRAY));
        expect(bucketByPosition).toEqual(expected);

        // Bucket regions must be contiguous in proxmap order.
        const firstSeen = new Map<number, number>();
        const lastSeen = new Map<number, number>();
        bucketByPosition.forEach((bucket, position) => {
            if (!firstSeen.has(bucket)) {
                firstSeen.set(bucket, position);
            }
            lastSeen.set(bucket, position);
        });
        for (const [bucket, first] of firstSeen) {
            const last = lastSeen.get(bucket) as number;
            const occurrences = bucketByPosition.filter((value) => value === bucket).length;
            expect(last - first + 1).toBe(occurrences);
        }
    });

    it("handles an empty array without emitting an empty frame", () => {
        const frames = collect({ array: [], target: 4 });
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.entities.length).toBeGreaterThan(0);
        }
        expect(frames[frames.length - 1]?.meta["found"]).toBe(false);
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(JSON.stringify(collect({ array: [5, 5, 5], target: 5 }))).toBe(
            JSON.stringify(collect({ array: [5, 5, 5], target: 5 })),
        );
    });
});
