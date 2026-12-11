/**
 * out-of-boundary-paths.test.ts - Recursive enumeration oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./out-of-boundary-paths";

interface GridInput {
    rows: number;
    cols: number;
    startRow: number;
    startCol: number;
    maxMove: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every walk and count the ones that step outside. */
function brute(rows: number, cols: number, r: number, c: number, moves: number): number {
    if (moves === 0) return 0;
    let total = 0;
    for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
    ] as Array<[number, number]>) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) total += 1;
        else total += brute(rows, cols, nr, nc, moves - 1);
    }
    return total;
}

describe("Out of Boundary Paths", () => {
    it("matches brute-force enumeration on small grids", () => {
        const cases: GridInput[] = [
            { rows: 2, cols: 2, startRow: 0, startCol: 0, maxMove: 2 },
            { rows: 1, cols: 3, startRow: 0, startCol: 1, maxMove: 2 },
            { rows: 2, cols: 3, startRow: 1, startCol: 1, maxMove: 1 },
            { rows: 1, cols: 1, startRow: 0, startCol: 0, maxMove: 1 },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(
                brute(input.rows, input.cols, input.startRow, input.startCol, input.maxMove),
            );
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
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
