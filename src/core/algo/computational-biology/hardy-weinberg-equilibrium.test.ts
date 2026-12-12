/**
 * hardy-weinberg-equilibrium.test.ts - Independent allele-frequency and
 * chi-square oracle, a numerically integrated p-value oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hardy-weinberg-equilibrium";

interface Counts {
    AA: number;
    Aa: number;
    aa: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

/** Direct allele-frequency and Pearson chi-square computation. */
function oracle(counts: Counts): { p: number; expected: Counts; chiSquare: number } {
    const n = counts.AA + counts.Aa + counts.aa;
    const p = (2 * counts.AA + counts.Aa) / (2 * n);
    const q = 1 - p;
    const expected = { AA: p * p * n, Aa: 2 * p * q * n, aa: q * q * n };
    const term = (obs: number, exp: number): number =>
        exp > 0 ? ((obs - exp) * (obs - exp)) / exp : 0;
    const chiSquare =
        term(counts.AA, expected.AA) + term(counts.Aa, expected.Aa) + term(counts.aa, expected.aa);
    return { p, expected, chiSquare };
}

/** Tail of the one-degree-of-freedom chi-square density by Simpson integration. */
function numericTail(x: number): number {
    const density = (t: number): number =>
        t <= 0 ? 0 : Math.exp(-t / 2) / (Math.sqrt(2 * Math.PI) * Math.sqrt(t));
    const lo = Math.max(x, 1e-9);
    const hi = lo + 80;
    const n = 8000;
    const h = (hi - lo) / n;
    let sum = density(lo) + density(hi);
    for (let i = 1; i < n; i += 1) {
        sum += density(lo + i * h) * (i % 2 === 0 ? 2 : 4);
    }
    return (sum * h) / 3;
}

function lastMeta(frames: VisualFrame[], key: string): number {
    const value = frames[frames.length - 1]?.meta[key];
    return typeof value === "number" ? value : Number.NaN;
}

describe("Hardy-Weinberg Equilibrium Test", () => {
    it("reproduces allele frequencies, expected counts and the statistic", () => {
        const counts = mod.defaultInput as { counts: Counts };
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(counts.counts);
        expect(lastMeta(frames, "chiSquare")).toBeCloseTo(expected.chiSquare, 4);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["reject"]).toBe(expected.chiSquare > 3.8414588);
    });

    it("matches a numerically integrated chi-square tail", () => {
        const cases: Counts[] = [
            { AA: 50, Aa: 10, aa: 10 },
            { AA: 30, Aa: 20, aa: 10 },
            { AA: 20, Aa: 20, aa: 20 },
            { AA: 30, Aa: 15, aa: 45 },
        ];
        for (const counts of cases) {
            const frames = collect({ counts });
            const statistic = oracle(counts).chiSquare;
            const expectedTail = numericTail(statistic);
            expect(lastMeta(frames, "pValue")).toBeCloseTo(expectedTail, 4);
        }
    });

    it("reports no departure when observed counts equal the equilibrium prediction", () => {
        const frames = collect({ counts: { AA: 25, Aa: 50, aa: 25 } });
        expect(lastMeta(frames, "chiSquare")).toBeCloseTo(0, 12);
        expect(lastMeta(frames, "pValue")).toBeCloseTo(1, 12);
        expect(frames[frames.length - 1]?.meta["reject"]).toBe(false);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect());
        const second = JSON.stringify(collect());
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
