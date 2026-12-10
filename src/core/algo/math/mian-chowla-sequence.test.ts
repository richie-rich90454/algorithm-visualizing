/** Sidon and minimality property oracles, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./mian-chowla-sequence";
import type { VisualFrame } from "@/types";

function pairwiseSums(values: number[]): Set<number> {
    const sums = new Set<number>();
    for (let i = 0; i < values.length; i += 1) {
        for (let j = i; j < values.length; j += 1) {
            sums.add((values[i] as number) + (values[j] as number));
        }
    }
    return sums;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
        expect(lines.has(i)).toBe(true);
    }
}

describe("Mian-Chowla Sequence", () => {
    it("matches the known prefix", () => {
        const frames = [...mod.run({ terms: 8 })];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["sequence"]).toEqual([1, 2, 4, 8, 13, 21, 31, 45]);
    });

    it("produces a Sidon set", () => {
        const frames = [...mod.run({ terms: 10 })];
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        const sums = pairwiseSums(sequence);
        expect(sums.size).toBe((sequence.length * (sequence.length + 1)) / 2);
    });

    it("takes the smallest admissible value at every step", () => {
        const frames = [...mod.run({ terms: 9 })];
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        for (let k = 1; k < sequence.length; k += 1) {
            const prefix = sequence.slice(0, k);
            const sums = pairwiseSums(prefix);
            const last = prefix[prefix.length - 1] as number;
            for (let m = last + 1; m < (sequence[k] as number); m += 1) {
                let collides = sums.has(2 * m);
                for (const a of prefix) if (sums.has(m + a)) collides = true;
                expect(collides).toBe(true);
            }
        }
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
        expect(count).toBeGreaterThan(10);
        expect(generator.next().done).toBe(true);
    });
});
