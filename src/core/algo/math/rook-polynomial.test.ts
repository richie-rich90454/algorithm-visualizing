/**
 * rook-polynomial.test.ts – Brute-force oracle, closed form for full boards,
 * frame shape, line coverage, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./rook-polynomial";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every subset of allowed cells. */
function bruteForce(rows: number, cols: number, forbidden: Array<[number, number]>): number[] {
    const blocked = new Set(forbidden.map(([r, c]) => `${r},${c}`));
    const cells: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) if (!blocked.has(`${r},${c}`)) cells.push([r, c]);
    }
    const counts = new Array(Math.min(rows, cols) + 1).fill(0);
    for (let subset = 0; subset < 1 << cells.length; subset += 1) {
        const usedRows = new Set<number>();
        const usedCols = new Set<number>();
        let k = 0;
        let valid = true;
        for (let i = 0; i < cells.length; i += 1) {
            if ((subset & (1 << i)) === 0) continue;
            const [r, c] = cells[i] as [number, number];
            if (usedRows.has(r) || usedCols.has(c)) {
                valid = false;
                break;
            }
            usedRows.add(r);
            usedCols.add(c);
            k += 1;
        }
        if (valid) counts[k] += 1;
    }
    return counts;
}

/** Closed form for a full n x n board: r[k] = C(n,k)^2 k!. */
function fullBoard(n: number): number[] {
    const choose = (a: number, b: number): number => {
        let result = 1;
        for (let i = 0; i < b; i += 1) result = (result * (a - i)) / (i + 1);
        return result;
    };
    const factorial = (a: number): number => (a <= 1 ? 1 : a * factorial(a - 1));
    return Array.from({ length: n + 1 }, (_, k) => choose(n, k) ** 2 * factorial(k));
}

describe("Rook Polynomial", () => {
    it("matches the brute-force oracle on the default board", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1];
        expect(last?.meta["rookNumbers"]).toEqual(bruteForce(4, 4, [[0, 0], [1, 2], [3, 1]]));
    });

    it("matches the closed form on full boards", () => {
        for (const n of [2, 3, 4]) {
            const frames = collect({ rows: n, cols: n, forbidden: [] });
            const last = frames[frames.length - 1];
            expect(last?.meta["rookNumbers"]).toEqual(fullBoard(n));
        }
    });

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
