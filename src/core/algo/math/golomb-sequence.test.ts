/** OEIS prefix, self-description property, frame shape, and determinism for Golomb's sequence. */
import { describe, expect, it } from "vitest";
import mod from "./golomb-sequence";
import type { VisualFrame } from "@/types";

const OEIS: number[] = [
    1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 9,
    10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13,
    14, 14, 14, 14, 14, 14, 15, 15, 15, 15,
];

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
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

/** Check the defining fixed point on the runs that are complete in the prefix. */
function checkSelfDescribing(terms: number[]): void {
    const max = Math.max(...terms);
    for (let value = 1; value <= max; value += 1) {
        const occurrences = terms.filter((term) => term === value).length;
        if (value < max) expect(occurrences).toBe(terms[value - 1]);
        else expect(occurrences).toBeLessThanOrEqual(terms[value - 1] as number);
    }
    for (let i = 1; i < terms.length; i += 1) expect(terms[i]).toBeGreaterThanOrEqual(terms[i - 1] as number);
}

describe("Golomb Sequence", () => {
    for (const count of [2, 10, 20, 40, 60]) {
        it(`matches OEIS A001462 for the first ${count} terms`, () => {
            const frames = [...mod.run({ count })];
            checkFrames(frames, count >= 2);
            const final = frames[frames.length - 1]?.meta;
            const terms = final?.["terms"] as number[];
            expect(terms).toEqual(OEIS.slice(0, count));
            checkSelfDescribing(terms);
        });
    }

    it("handles a single term", () => {
        const frames = [...mod.run({ count: 1 })];
        expect(frames[frames.length - 1]?.meta["terms"]).toEqual([1]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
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
