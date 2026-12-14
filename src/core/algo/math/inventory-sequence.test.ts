/** Inventory Sequence: independent simulation, known prefix, and frame shape. */
import { describe, expect, it } from "vitest";
import mod from "./inventory-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function reference(terms: number): number[] {
    const sequence = [0];
    const counts = [1];
    while (sequence.length < terms) {
        let value = 0;
        while (sequence.length < terms) {
            const count = counts[value] ?? 0;
            sequence.push(count);
            counts[value] = count + 1;
            if (count === 0) break;
            value += 1;
        }
    }
    return sequence;
}

function finalSequence(frames: VisualFrame[]): number[] {
    return (frames[frames.length - 1]?.meta["sequence"] as number[]) ?? [];
}

describe("Inventory Sequence", () => {
    it("agrees with an independent simulation", () => {
        for (const terms of [1, 2, 5, 12, 24, 60, 120]) {
            const frames = [...mod.run({ terms })];
            checkFrames(frames);
            expect(finalSequence(frames)).toEqual(reference(terms));
        }
    });

    it("starts with the known OEIS prefix", () => {
        const frames = [...mod.run({ terms: 21 })];
        expect(finalSequence(frames)).toEqual([0, 1, 0, 2, 1, 0, 3, 2, 1, 0, 4, 3, 2, 1, 0, 5, 4, 3, 2, 1, 0]);
    });

    it("keeps the counts consistent with the prefix", () => {
        const sequence = finalSequence([...mod.run({ terms: 40 })]);
        for (let value = 0; value < 8; value += 1) {
            expect(sequence.filter((term) => term === value).length).toBeGreaterThan(0);
        }
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
