/** Known OEIS values, recurrence replay, frame shape, coverage, and determinism for Keith numbers. */
import { describe, expect, it } from "vitest";
import mod from "./keith-numbers";
import type { VisualFrame } from "@/types";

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

/** Recompute the digit recurrence and report whether it hits n. */
function hits(n: number): boolean {
    const width = String(n).length;
    const terms = String(n).split("").map(Number);
    for (let guard = 0; guard < 100; guard += 1) {
        const last = terms[terms.length - 1] as number;
        if (last === n) return true;
        if (last > n) return false;
        let next = 0;
        for (let i = terms.length - width; i < terms.length; i += 1) next += terms[i] ?? 0;
        terms.push(next);
    }
    return false;
}

describe("Keith Numbers", () => {
    const cases: Array<{ limit: number; expected: number[] }> = [
        { limit: 100, expected: [14, 19, 28, 47, 61, 75] },
        { limit: 300, expected: [14, 19, 28, 47, 61, 75, 197] },
        { limit: 1000, expected: [14, 19, 28, 47, 61, 75, 197, 742] },
    ];
    for (const { limit, expected } of cases) {
        it(`finds the Keith numbers up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames, limit >= 300);
            const found = frames[frames.length - 1]?.meta["found"] as number[];
            expect(found).toEqual(expected);
            for (let n = 10; n <= limit; n += 1) expect(hits(n)).toBe(expected.includes(n));
        });
    }

    it("14 regenerates from its digits", () => {
        const terms = [1, 4];
        while ((terms[terms.length - 1] as number) < 14) {
            const width = 2;
            terms.push(terms.slice(-width).reduce((total, value) => total + value, 0));
        }
        expect(terms[terms.length - 1]).toBe(14);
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
