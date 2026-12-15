/**
 * different-ways-to-add-parentheses.test.ts - Independent recursive split
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./different-ways-to-add-parentheses";

interface Task {
    numbers: number[];
    ops: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function apply(op: string, a: number, b: number): number {
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    return a * b;
}

/** Recursively split the slice at every operator and collect all results. */
function oracle(task: Task): number[] {
    const walk = (numbers: number[], ops: string[]): number[] => {
        if (numbers.length <= 1) return numbers.slice();
        const out = new Set<number>();
        for (let k = 0; k < numbers.length - 1; k += 1) {
            const left = walk(numbers.slice(0, k + 1), ops.slice(0, k));
            const right = walk(numbers.slice(k + 1), ops.slice(k + 1));
            for (const a of left) {
                for (const b of right) out.add(apply(ops[k] ?? "+", a, b));
            }
        }
        return [...out].sort((a, b) => a - b);
    };
    return walk(task.numbers, task.ops);
}

describe("Different Ways to Add Parentheses", () => {
    it("matches the recursive split oracle", () => {
        const cases: Task[] = [
            { numbers: [2, 1, 1], ops: ["-", "-"] },
            { numbers: [1, 2, 3], ops: ["+", "*"] },
            { numbers: [2, 3, 4, 5], ops: ["-", "*", "+"] },
            { numbers: [7], ops: [] },
            { numbers: [4, 2], ops: ["*"] },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.results, JSON.stringify(task)).toEqual(oracle(task));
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
