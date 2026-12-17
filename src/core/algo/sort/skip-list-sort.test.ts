/**
 * skip-list-sort.test.ts – Property checks plus skip-list structure checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./skip-list-sort";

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

/** True when `small` appears in order inside `large`. */
function isSubsequence(small: number[], large: number[]): boolean {
    let cursor = 0;
    for (const value of large) {
        if (cursor < small.length && small[cursor] === value) {
            cursor += 1;
        }
    }
    return cursor === small.length;
}

describe("Skip List Sort", () => {
    it("exposes the documented frame shape on the default input", () => {
        const frames = collect(mod.defaultInput);
        checkShape(frames);
        checkEveryLineReferenced(frames);
    });

    it("sorts like an independent reference on many inputs", () => {
        const cases: number[][] = [
            [],
            [1],
            [2, 1],
            [3, 1, 2, 1],
            [5, 4, 3, 2, 1],
            [0, -3, 7, -3, 2],
            [1, 1, 1],
        ];
        for (const values of cases) {
            const frames = collect(values);
            checkShape(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["sorted"]).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("keeps every lane sorted and nested inside the lane below", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const chains = last.meta["chains"] as number[][];
        const expected = [...(mod.defaultInput as number[])].sort((a, b) => a - b);
        expect(chains[0]).toEqual(expected);
        for (let level = 0; level < chains.length; level += 1) {
            const chain = chains[level] as number[];
            expect([...chain].sort((a, b) => a - b)).toEqual(chain);
            if (level > 0) {
                expect(isSubsequence(chain, chains[level - 1] as number[])).toBe(true);
                expect(chain.length).toBeLessThanOrEqual((chains[level - 1] as number[]).length);
            }
        }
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
