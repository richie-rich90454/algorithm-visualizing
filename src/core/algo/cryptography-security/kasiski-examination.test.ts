/** kasiski-examination.test.ts - Independent gap multiset, GCD, key length, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./kasiski-examination";
import type { VisualFrame } from "@/types";

function gcd(a: number, b: number): number {
    return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

/** Independent Kasiski gap collection over consecutive trigram occurrences. */
function referenceGaps(text: string): number[] {
    const chars = [...text.toUpperCase()];
    const seen = new Map<string, number[]>();
    const gaps: number[] = [];
    for (let i = 0; i + 3 <= chars.length; i += 1) {
        const key = chars.slice(i, i + 3).join("");
        const list = seen.get(key) ?? [];
        if (list.length > 0) gaps.push(i - (list[list.length - 1] ?? 0));
        list.push(i);
        seen.set(key, list);
    }
    return gaps;
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(10);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("Kasiski Examination", () => {
    it("collects the same gaps and GCD as an independent scan", () => {
        const input = mod.defaultInput as { text: string };
        const frames = [...mod.run(input)];
        checkFrames(frames, [...input.text].length);
        const expected = referenceGaps(input.text);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["distances"]).toEqual(expected);
        const expectedGcd = expected.reduce(gcd);
        expect(final?.["gcd"]).toBe(expectedGcd);
        expect(final?.["keyLength"]).toBe(5);
    });

    it("reports a key length that divides every gap", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]?.meta;
        const length = Number(final?.["keyLength"]);
        const gaps = final?.["distances"] as number[];
        expect(length).toBeGreaterThan(1);
        for (const gap of gaps) expect(gap % length).toBe(0);
    });

    it("falls back to a key length of one when nothing repeats", () => {
        const frames = [...mod.run({ text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["keyLength"]).toBe(1);
        expect(final?.["distances"]).toEqual([]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
