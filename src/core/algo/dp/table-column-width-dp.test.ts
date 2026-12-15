/** table-column-width-dp.test.ts - Correctness against exhaustive width assignments. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./table-column-width-dp";

interface Input {
    columns: number[][];
    maxWidth: number;
    heightPenalty: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        seen.add(f.codeLineNumber ?? 0);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < pc.length; line += 1) expect(seen.has(line)).toBe(true);
}

function height(words: number[], width: number): number {
    let lines = 1;
    let used = 0;
    for (const length of words) {
        const needed = used === 0 ? length : used + 1 + length;
        if (needed <= width) {
            used = needed;
        } else {
            lines += 1;
            used = length;
        }
    }
    return lines;
}

function objective(input: Input, widths: number[]): number {
    let tallest = 0;
    for (let j = 0; j < widths.length; j += 1) {
        tallest = Math.max(tallest, height(input.columns[j] ?? [1], widths[j] ?? 1));
    }
    return widths.reduce((sum, w) => sum + w, 0) + input.heightPenalty * tallest;
}

/** Independent oracle: enumerate every legal width vector. */
function brute(input: Input): number {
    let best = Number.POSITIVE_INFINITY;
    const visit = (j: number, widths: number[]): void => {
        if (j === input.columns.length) {
            best = Math.min(best, objective(input, widths));
            return;
        }
        const words = input.columns[j] ?? [1];
        const low = Math.max(...words);
        for (let w = low; w <= input.maxWidth; w += 1) {
            widths.push(w);
            visit(j + 1, widths);
            widths.pop();
        }
    };
    visit(0, []);
    return best;
}

describe("Table Column Width DP", () => {
    const input = mod.defaultInput as Input;

    it("matches exhaustive width enumeration", () => {
        const fs = frames(input);
        shapes(fs);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(input), 9);
    });

    it("returns widths that are legal and achieve the reported objective", () => {
        const fs = frames(input);
        const final = fs[fs.length - 1];
        const widths = final?.meta["widths"] as number[];
        expect(widths.length).toBe(input.columns.length);
        widths.forEach((w, j) => {
            expect(w).toBeGreaterThanOrEqual(Math.max(...(input.columns[j] ?? [1])));
            expect(w).toBeLessThanOrEqual(input.maxWidth);
        });
        expect(objective(input, widths)).toBeCloseTo(Number(final?.meta["answer"]), 9);
    });

    it("handles a single column", () => {
        const single: Input = { columns: [[4, 4, 4]], maxWidth: 10, heightPenalty: 3 };
        const fs = frames(single);
        expect(fs[fs.length - 1]?.meta["answer"]).toBeCloseTo(brute(single), 9);
    });

    it("terminates cleanly and is deterministic", () => {
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(g.next().done).toBe(true);
        expect(JSON.stringify(frames(input))).toBe(JSON.stringify(frames(input)));
    });
});
