/**
 * tiling-rectangle-fewest-squares.test.ts - Independent grid-fill oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tiling-rectangle-fewest-squares";

interface Task {
    rows: number;
    cols: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Exact oracle that fills the first empty grid cell with every fitting square.
 * It reasons about covered cells, not about rectangle intervals, so it is
 * independent of the module's recurrence.
 */
function oracle(rows: number, cols: number): number {
    const total = rows * cols;
    const full = total >= 32 ? -1 : (1 << total) - 1;
    if (full < 0) throw new Error("oracle grid too large for a 32-bit mask");
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === full) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let cell = 0;
        while ((mask & (1 << cell)) !== 0) cell += 1;
        const row = Math.floor(cell / cols);
        const col = cell % cols;
        let best = Number.POSITIVE_INFINITY;
        for (let side = Math.min(rows - row, cols - col); side >= 1; side -= 1) {
            let add = 0;
            let fits = true;
            for (let dr = 0; dr < side && fits; dr += 1) {
                for (let dc = 0; dc < side; dc += 1) {
                    const bit = 1 << ((row + dr) * cols + (col + dc));
                    if ((mask & bit) !== 0) {
                        fits = false;
                        break;
                    }
                    add |= bit;
                }
            }
            if (!fits) continue;
            best = Math.min(best, 1 + solve(mask | add));
        }
        memo.set(mask, best);
        return best;
    };
    return solve(0);
}

describe("Tiling a Rectangle with the Fewest Squares", () => {
    it("matches the grid-fill oracle on small rectangles", () => {
        const cases: Task[] = [
            { rows: 2, cols: 3 },
            { rows: 3, cols: 3 },
            { rows: 3, cols: 4 },
            { rows: 4, cols: 4 },
            { rows: 3, cols: 5 },
            { rows: 4, cols: 5 },
            { rows: 4, cols: 6 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(task)).toBe(oracle(task.rows, task.cols));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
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
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
