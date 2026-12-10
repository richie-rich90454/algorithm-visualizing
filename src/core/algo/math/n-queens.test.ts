/**
 * n-queens.test.ts – Brute-force solution-count oracle, solution validity,
 * frame-shape, determinism, and termination checks for N-Queens.
 */
import { describe, expect, it } from "vitest";
import mod from "./n-queens";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent exhaustive search, written from scratch in the test. */
function countSolutions(n: number): number {
    let count = 0;
    const rows: number[] = new Array(n).fill(-1);
    const place = (col: number): void => {
        if (col === n) {
            count += 1;
            return;
        }
        for (let row = 0; row < n; row += 1) {
            let safe = true;
            for (let c = 0; c < col; c += 1) {
                const other = rows[c] as number;
                if (other === row || Math.abs(other - row) === col - c) {
                    safe = false;
                    break;
                }
            }
            if (safe) {
                rows[col] = row;
                place(col + 1);
                rows[col] = -1;
            }
        }
    };
    place(0);
    return count;
}

describe("N-Queens", () => {
    it("matches the brute-force solution count", () => {
        for (const n of [1, 2, 3, 4, 5, 6]) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.solutions).toBe(countSolutions(n));
        }
    });

    it("draws only valid complete boards on solution frames", () => {
        const frames = collect({ n: 5 });
        const solutionFrames = frames.filter((frame) => frame.codeLineNumber === 1);
        expect(solutionFrames.length).toBe(countSolutions(5));
        for (const frame of solutionFrames) {
            const queens = frame.entities
                .filter((entity) => entity.metadata.queen === true)
                .map((entity) => ({
                    row: Number(entity.metadata.row),
                    col: Number(entity.metadata.col),
                }));
            expect(queens.length).toBe(5);
            for (let i = 0; i < queens.length; i += 1) {
                for (let j = i + 1; j < queens.length; j += 1) {
                    const a = queens[i] as { row: number; col: number };
                    const b = queens[j] as { row: number; col: number };
                    expect(a.row).not.toBe(b.row);
                    expect(a.col).not.toBe(b.col);
                    expect(Math.abs(a.row - b.row)).not.toBe(Math.abs(a.col - b.col));
                }
            }
        }
    });

    it("yields well-formed, in-range frames", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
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
