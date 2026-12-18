import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maxsat";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function satisfied(clauses: number[][], assignment: boolean[]): number {
    let count = 0;
    for (const clause of clauses) {
        let sat = false;
        for (const literal of clause) {
            const value = assignment[Math.abs(literal) - 1];
            if (value === undefined) continue;
            if ((literal > 0 && value) || (literal < 0 && !value)) {
                sat = true;
                break;
            }
        }
        if (sat) count += 1;
    }
    return count;
}

function brute(clauses: number[][], n: number): number {
    let best = -1;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const assignment = Array.from({ length: n }, (_, index) => ((mask >> index) & 1) === 1);
        best = Math.max(best, satisfied(clauses, assignment));
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

describe("MaxSAT", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(1000);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("finds the optimal count on the default input", () => {
        const { numVariables, clauses } = mod.defaultInput as {
            numVariables: number;
            clauses: number[][];
        };
        const last = collect(mod.defaultInput).pop() as VisualFrame;
        expect(last.meta.best).toBe(brute(clauses, numVariables));
        const assignment = (last.meta.assignment as number[]).map((value) => value === 1);
        expect(satisfied(clauses, assignment)).toBe(brute(clauses, numVariables));
    });

    it("matches brute force across random formulas", () => {
        let seed = 86420;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const n = next() % 7;
            const m = next() % 8;
            const clauses: number[][] = Array.from({ length: m }, () => {
                const size = next() % 4;
                return Array.from({ length: size }, () => {
                    const variable = 1 + (next() % Math.max(1, n));
                    return next() & 1 ? variable : -variable;
                });
            });
            const frames = collect({ numVariables: n, clauses });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = brute(clauses, n);
            expect(last.meta.best).toBe(expected);
            const assignment = (last.meta.assignment as number[]).map((value) => value === 1);
            expect(satisfied(clauses, assignment)).toBe(expected);
        }
    });

    it("handles an empty clause list and an empty clause", () => {
        const none = collect({ numVariables: 3, clauses: [] }).pop() as VisualFrame;
        expect(none.meta.best).toBe(0);
        const contradiction = collect({ numVariables: 2, clauses: [[], [1]] }).pop() as VisualFrame;
        expect(contradiction.meta.best).toBe(1);
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });
});
