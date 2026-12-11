/** Independent hereditary evaluator, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./goodstein-sequence";
import type { VisualFrame } from "@/types";

/** Independent rebasing of the hereditary representation. */
function bump(n: number, base: number): number {
    if (n < base) return n;
    let total = 0;
    let x = n;
    let exponent = 0;
    while (x > 0) {
        const digit = x % base;
        if (digit > 0) total += digit * Math.pow(base + 1, bump(exponent, base));
        x = Math.floor(x / base);
        exponent += 1;
    }
    return total;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Goodstein Sequence", () => {
    it("reaches zero from 2", () => {
        const list = frames({ n: 2, maxSteps: 10 });
        expect(list[list.length - 1]?.meta["sequence"]).toEqual([2, 2, 1, 0]);
        expect(list[list.length - 1]?.meta["reachedZero"]).toBe(true);
    });

    it("reaches zero from 3", () => {
        const list = frames({ n: 3, maxSteps: 12 });
        checkShape(list, true);
        expect(list[list.length - 1]?.meta["sequence"]).toEqual([3, 3, 3, 2, 1, 0]);
    });

    it("follows the hereditary rule step by step", () => {
        const list = frames({ n: 4, maxSteps: 6 });
        const sequence = list[list.length - 1]?.meta["sequence"] as number[];
        expect(sequence.length).toBeGreaterThan(2);
        for (let i = 1; i < sequence.length; i += 1) {
            const base = 2 + (i - 1);
            expect(sequence[i]).toBe(bump(sequence[i - 1] as number, base) - 1);
        }
    });

    it("respects the step budget", () => {
        const list = frames({ n: 4, maxSteps: 3 });
        const sequence = list[list.length - 1]?.meta["sequence"] as number[];
        expect(sequence.length).toBeLessThanOrEqual(4);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
