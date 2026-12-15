/**
 * number-of-ways-to-paint-n-3-grid.test.ts - Independent cell-by-cell coloring
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./number-of-ways-to-paint-n-3-grid";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every coloring of the n by 3 grid and prune adjacent equals. */
function oracle(n: number): number {
    const cols = 3;
    const cells = n * cols;
    const grid = new Array<number>(cells).fill(-1);
    let count = 0;
    const walk = (index: number): void => {
        if (index === cells) {
            count += 1;
            return;
        }
        const row = Math.floor(index / cols);
        const col = index % cols;
        for (let color = 0; color < 3; color += 1) {
            if (col > 0 && grid[index - 1] === color) continue;
            if (row > 0 && grid[index - cols] === color) continue;
            grid[index] = color;
            walk(index + 1);
        }
        grid[index] = -1;
    };
    walk(0);
    return count;
}

describe("Painting a Grid With Three Different Colors", () => {
    it("matches exhaustive coloring enumeration", () => {
        for (const n of [1, 2, 3, 4]) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, String(n)).toBe(oracle(n));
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
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
