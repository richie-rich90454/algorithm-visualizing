/**
 * semi-standard-young-tableaux-dp.test.ts - Exhaustive filling enumeration as
 * an independent oracle, plus frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./semi-standard-young-tableaux-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every filling with rows weak and columns strict. */
function brute(lambda: number[], maxEntry: number): number {
    const cells: Array<[number, number]> = [];
    for (let row = 0; row < lambda.length; row += 1) {
        for (let col = 0; col < (lambda[row] ?? 0); col += 1) cells.push([row, col]);
    }
    const grid = lambda.map((length) => new Array<number>(length).fill(0));
    let count = 0;
    const walk = (index: number): void => {
        if (index === cells.length) {
            count += 1;
            return;
        }
        const [row, col] = cells[index] as [number, number];
        for (let value = 1; value <= maxEntry; value += 1) {
            if (col > 0 && (grid[row]?.[col - 1] ?? 0) > value) continue;
            if (row > 0 && (grid[row - 1]?.[col] ?? 0) >= value) continue;
            (grid[row] as number[])[col] = value;
            walk(index + 1);
        }
        (grid[row] as number[])[col] = 0;
    };
    walk(0);
    return count;
}

describe("Semistandard Young Tableaux (DP)", () => {
    it("matches exhaustive tableau enumeration", () => {
        const cases = [
            { shape: [3, 2], maxEntry: 3 },
            { shape: [2, 1], maxEntry: 2 },
            { shape: [2, 2, 1], maxEntry: 3 },
            { shape: [4], maxEntry: 2 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            expect(Number(last?.meta.answer)).toBe(brute(settings.shape, settings.maxEntry));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
