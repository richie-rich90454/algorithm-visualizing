/**
 * hash-sort.test.ts – Property checks against an independent sort.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hash-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(typeof frame.description).toBe("string");
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe(mod.visualType);
        expect(frame.meta).toBeDefined();
    });
}

function checkEveryLineReferenced(frames: VisualFrame[]): void {
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function multiset(values: number[]): number[] {
    return [...values].sort((a, b) => a - b);
}

describe("Hash Sort", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("matches an independent sort and preserves the multiset at every frame", () => {
        const cases: number[][] = [
            [],
            [1],
            [2, 1],
            [3, 1, 2, 1],
            [5, 4, 3, 2, 1],
            [0, -3, 7, -3, 2],
            [1, 1, 1],
            [12, -5, 0, 12, 9, 4],
        ];
        for (const values of cases) {
            const frames = collect(values);
            checkShape(frames);
            const expected = multiset(values);
            for (const frame of frames) {
                expect(multiset(frame.entities.map((entity) => entity.value as number))).toEqual(
                    expected,
                );
            }
            const last = frames[frames.length - 1] as VisualFrame;
            const emitted = last.entities.map((entity) => entity.value as number);
            expect(emitted).toEqual(expected);
        }
    });

    it("chooses about sqrt(n) buckets", () => {
        const frames = collect([9, 8, 7, 6, 5, 4, 3, 2, 1]);
        expect((frames[0] as VisualFrame).meta["buckets"]).toBe(3);
    });

    it("is deterministic across two runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
