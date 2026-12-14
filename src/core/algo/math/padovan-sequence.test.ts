import { describe, expect, it } from "vitest";
import mod from "./padovan-sequence";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

/** Independent oracle: memoized recursion straight from the definition. */
function oracle(n: number, memo = new Map<number, number>()): number {
    if (n <= 2) return 1;
    const cached = memo.get(n);
    if (cached !== undefined) return cached;
    const value = oracle(n - 2, memo) + oracle(n - 3, memo);
    memo.set(n, value);
    return value;
}

/** Independent oracle for the plastic number: bisect x^3 - x - 1. */
function plasticNumber(): number {
    let low = 1;
    let high = 2;
    for (let i = 0; i < 100; i += 1) {
        const middle = (low + high) / 2;
        if (middle ** 3 - middle - 1 > 0) high = middle;
        else low = middle;
    }
    return (low + high) / 2;
}

describe("Padovan Sequence", () => {
    it("matches the recursive definition", () => {
        const final = last();
        const sequence = final.meta["sequence"] as number[];
        const n = (mod.defaultInput as { n: number }).n;
        expect(sequence).toHaveLength(n + 1);
        sequence.forEach((value, index) => expect(value).toBe(oracle(index)));
    });

    it("starts with the published terms", () => {
        const sequence = last().meta["sequence"] as number[];
        expect(sequence.slice(0, 12)).toEqual([1, 1, 1, 2, 2, 3, 4, 5, 7, 9, 12, 16]);
    });

    it("converges toward the plastic number", () => {
        const ratio = last().meta["ratio"] as number;
        expect(Math.abs(ratio - plasticNumber())).toBeLessThan(0.01);
    });

    it("handles a short sequence", () => {
        const final = last({ n: 2 });
        expect(final.meta["sequence"]).toEqual([1, 1, 1]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
