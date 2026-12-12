/**
 * waterman-smith-beyer-gap.test.ts - Independent alignment enumeration oracle,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./waterman-smith-beyer-gap";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], requireAllLines = true): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    if (requireAllLines) {
        for (let line = 0; line < pc.length; line += 1) {
            expect(seen.has(line), `line ${line} referenced`).toBe(true);
        }
    }
}

function gapFunction(table: number[], length: number): number {
    if (length <= 0) return 0;
    const max = table.length - 1;
    if (length <= max) return table[length] ?? 0;
    return (table[max] ?? 0) + (length - max);
}

/** Enumerate every alignment by walking columns and charging gap runs as they close. */
function brute(a: string, b: string, gapCosts: number[]): number {
    const sub = (x: string, y: string): number => (x === y ? 0 : 1);
    let best = Number.POSITIVE_INFINITY;
    const walk = (i: number, j: number, run: "A" | "B" | null, runLen: number, cost: number): void => {
        if (cost >= best) return;
        if (i === a.length && j === b.length) {
            best = Math.min(best, cost + (run ? gapFunction(gapCosts, runLen) : 0));
            return;
        }
        if (i < a.length && j < b.length) {
            const closed = cost + (run ? gapFunction(gapCosts, runLen) : 0);
            walk(i + 1, j + 1, null, 0, closed + sub(a[i] ?? "", b[j] ?? ""));
        }
        if (i < a.length) {
            if (run === "B") walk(i + 1, j, "B", runLen + 1, cost);
            else walk(i + 1, j, "B", 1, cost + (run ? gapFunction(gapCosts, runLen) : 0));
        }
        if (j < b.length) {
            if (run === "A") walk(i, j + 1, "A", runLen + 1, cost);
            else walk(i, j + 1, "A", 1, cost + (run ? gapFunction(gapCosts, runLen) : 0));
        }
    };
    walk(0, 0, null, 0, 0);
    return best;
}

describe("Waterman-Smith-Beyer Alignment", () => {
    it("matches exhaustive alignment enumeration", () => {
        const cases: Array<{ a: string; b: string; gapCosts: number[] }> = [
            { a: "AGCT", b: "GCTA", gapCosts: [0, 2, 3, 5, 6] },
            { a: "AC", b: "A", gapCosts: [0, 2, 3] },
            { a: "AAAA", b: "AA", gapCosts: [0, 1, 3, 6] },
            { a: "GATTACA", b: "GCAT", gapCosts: [0, 2, 3, 5, 6] },
        ];
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const last = fs[fs.length - 1]!;
            expect(last.meta.cost, `${c.a}|${c.b}`).toBe(brute(c.a, c.b, c.gapCosts));
        }
    });

    it("returns a gapped pair that keeps both sequences", () => {
        const input = mod.defaultInput as { a: string; b: string };
        const fs = frames(input);
        shapes(fs);
        const last = fs[fs.length - 1]!;
        const alignedA = String(last.meta.a);
        const alignedB = String(last.meta.b);
        expect(alignedA.replace(/-/g, "")).toBe(input.a);
        expect(alignedB.replace(/-/g, "")).toBe(input.b);
        expect(alignedA.length).toBe(alignedB.length);
    });

    it("handles empty inputs without throwing", () => {
        const cases = [
            { a: "", b: "", gapCosts: [0, 2] },
            { a: "", b: "ABC", gapCosts: [0, 2, 4, 5] },
            { a: "A", b: "", gapCosts: [0, 3] },
        ];
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs, false);
            expect(fs.length).toBeGreaterThan(0);
            expect(fs[fs.length - 1]!.meta.cost).toBe(brute(c.a, c.b, c.gapCosts));
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
