/**
 * count-ways-to-make-array-with-product.test.ts - Independent divisor
 * enumeration oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./count-ways-to-make-array-with-product";

interface Task {
    n: number;
    k: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every ordered array of n positive integers with product k. */
function oracle(n: number, k: number): number {
    let count = 0;
    const walk = (position: number, remaining: number): void => {
        if (position === n) {
            if (remaining === 1) count += 1;
            return;
        }
        for (let value = 1; value <= remaining; value += 1) {
            if (remaining % value === 0) walk(position + 1, remaining / value);
        }
    };
    walk(0, k);
    return count;
}

describe("Count Ways to Make Array With Product", () => {
    it("matches exhaustive array enumeration", () => {
        const cases: Task[] = [
            { n: 3, k: 12 },
            { n: 2, k: 12 },
            { n: 3, k: 4 },
            { n: 1, k: 7 },
            { n: 4, k: 1 },
            { n: 2, k: 6 },
            { n: 5, k: 1 },
        ];
        for (const task of cases) {
            const frames = collect(task);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(task)).toBe(oracle(task.n, task.k));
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
