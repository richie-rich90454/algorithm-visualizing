/** Recurrence property, exact geometric limit, frame shape, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./wynn-epsilon";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function partialSums(terms: number): number[] {
    const out: number[] = [];
    let sum = 0;
    for (let k = 0; k < terms; k += 1) {
        sum += 1 / Math.pow(2, k);
        out.push(sum);
    }
    return out;
}

describe("Wynn's Epsilon Algorithm", () => {
    const terms = 8;

    it("starts from the geometric partial sums", () => {
        const frames = [...mod.run({ terms })];
        checkFrames(frames);
        const cols = frames[frames.length - 1]?.meta["columns"] as (number | null)[][];
        expect(cols[1]).toEqual(partialSums(terms));
    });

    it("satisfies the epsilon recurrence wherever both neighbors are defined", () => {
        const frames = [...mod.run({ terms })];
        const cols = frames[frames.length - 1]?.meta["columns"] as (number | null)[][];
        // cols[j] is column j-1; column m lives at cols[m+1].
        for (let m = 1; m < terms; m += 1) {
            for (let k = 0; k + m < terms; k += 1) {
                const current = cols[m]?.[k];
                const next = cols[m]?.[k + 1];
                const twoBack = cols[m - 1]?.[k + 1];
                if (typeof current !== "number" || typeof next !== "number" || typeof twoBack !== "number") continue;
                const difference = next - current;
                if (Math.abs(difference) < 1e-15) {
                    expect(cols[m + 1]?.[k]).toBeNull();
                } else {
                    const expected = twoBack + 1 / difference;
                    expect(cols[m + 1]?.[k] as number).toBeCloseTo(expected, 10);
                }
            }
        }
    });

    it("matches the closed form for the first accelerated columns", () => {
        const frames = [...mod.run({ terms })];
        const cols = frames[frames.length - 1]?.meta["columns"] as (number | null)[][];
        const sums = partialSums(terms);
        // Column 1 is the reciprocal difference of the partial sums.
        for (let k = 0; k + 1 < terms; k += 1) {
            expect(cols[2]?.[k] as number).toBeCloseTo(1 / ((sums[k + 1] as number) - (sums[k] as number)), 9);
        }
        // Column 2 is exact for a geometric series.
        for (let k = 0; k + 2 < terms; k += 1) expect(cols[3]?.[k] as number).toBeCloseTo(2, 9);
        expect(frames[frames.length - 1]?.meta["estimate"] as number).toBeCloseTo(2, 9);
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
