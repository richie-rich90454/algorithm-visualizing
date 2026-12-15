/**
 * kth-smallest-instructions.test.ts - Independent enumeration oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kth-smallest-instructions";

interface Task {
    row: number;
    col: number;
    k: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every move string, sort it, and take the 1-based k-th entry. */
function oracle(task: Task): string {
    const strings: string[] = [];
    const build = (v: number, h: number, prefix: string): void => {
        if (v === 0 && h === 0) {
            strings.push(prefix);
            return;
        }
        if (h > 0) build(v, h - 1, `${prefix}H`);
        if (v > 0) build(v - 1, h, `${prefix}V`);
    };
    build(task.row, task.col, "");
    strings.sort();
    if (strings.length === 0) return "";
    const index = Math.min(Math.max(1, task.k), strings.length) - 1;
    return strings[index] ?? "";
}

describe("Kth Smallest Instructions", () => {
    it("matches exhaustive lexicographic enumeration", () => {
        const cases: Task[] = [
            { row: 2, col: 3, k: 1 },
            { row: 2, col: 3, k: 4 },
            { row: 2, col: 3, k: 10 },
            { row: 3, col: 2, k: 7 },
            { row: 1, col: 1, k: 2 },
            { row: 0, col: 4, k: 3 },
            { row: 4, col: 0, k: 5 },
            { row: 0, col: 0, k: 1 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.instructions, JSON.stringify(task)).toBe(oracle(task));
        }
    });

    it("clamps a rank beyond the number of strings to the largest string", () => {
        const task: Task = { row: 2, col: 2, k: 999 };
        const frames = collect(task);
        const last = frames[frames.length - 1];
        expect(last?.meta.instructions).toBe(oracle({ ...task, k: 6 }));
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
