/**
 * sudoku-solver.test.ts – Known-solution oracle, constraint validation, frame
 * shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./sudoku-solver";

function collect(input: unknown) {
    return [...mod.run(input)];
}

const PUZZLE = "530070000600195000098000060800060003400803001700020006060000280000419005000080079";
const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

/** Every row, column, and 3x3 box must contain 1..9 exactly once. */
function isValidSolution(text: string): boolean {
    if (!/^[1-9]{81}$/.test(text)) {
        return false;
    }
    const cells = [...text].map(Number);
    for (let unit = 0; unit < 9; unit += 1) {
        const row = new Set<number>();
        const col = new Set<number>();
        const box = new Set<number>();
        for (let k = 0; k < 9; k += 1) {
            row.add(cells[unit * 9 + k] as number);
            col.add(cells[k * 9 + unit] as number);
            const boxRow = Math.floor(unit / 3) * 3 + Math.floor(k / 3);
            const boxCol = (unit % 3) * 3 + (k % 3);
            box.add(cells[boxRow * 9 + boxCol] as number);
        }
        if (row.size !== 9 || col.size !== 9 || box.size !== 9) {
            return false;
        }
    }
    return true;
}

describe("Sudoku Solver", () => {
    it("solves the classic puzzle to the known solution", () => {
        const frames = collect({ grid: PUZZLE });
        const last = frames[frames.length - 1];
        expect(last?.meta["solved"]).toBe(true);
        expect(last?.meta["solution"]).toBe(SOLUTION);
    });

    it("returns a valid grid that keeps every clue", () => {
        const frames = collect({ grid: PUZZLE });
        const last = frames[frames.length - 1];
        const solution = String(last?.meta["solution"]);
        expect(isValidSolution(solution)).toBe(true);
        for (let i = 0; i < 81; i += 1) {
            if (PUZZLE[i] !== "0") {
                expect(solution[i], `cell ${i}`).toBe(PUZZLE[i]);
            }
        }
    });

    it("reports no solution for contradictory clues", () => {
        const frames = collect({ grid: `${"11".padEnd(81, "0")}` });
        const last = frames[frames.length - 1];
        expect(last?.meta["solved"]).toBe(false);
    });

    it("yields well-formed, in-range frames with every line referenced", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(81);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(second.map((frame) => frame.description));
    });
});
