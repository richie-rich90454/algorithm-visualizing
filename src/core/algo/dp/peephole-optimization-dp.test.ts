/**
 * peephole-optimization-dp.test.ts - Exhaustive rewrite enumeration as an
 * independent oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./peephole-optimization-dp";

interface Rule {
    pattern: string[];
    replacement: string[];
    cost: number;
}

const model = {
    instructions: ["A", "B", "C", "A", "B", "C"],
    costs: { A: 3, B: 1, C: 2 } as Record<string, number>,
    rules: [
        { pattern: ["A", "B"], replacement: ["X"], cost: 2 },
        { pattern: ["B", "C"], replacement: ["Y"], cost: 1 },
        { pattern: ["A", "B", "C"], replacement: ["Z"], cost: 2 },
    ] as Rule[],
};

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every rewrite at every position, with no memoization. */
function bruteForce(instructions: string[], costs: Record<string, number>, rules: Rule[]): number {
    const cost = (index: number): number => {
        if (index === instructions.length) return 0;
        let best = (costs[instructions[index] ?? ""] ?? 1) + cost(index + 1);
        for (const rule of rules) {
            const matches = rule.pattern.every(
                (token, offset) => instructions[index + offset] === token,
            );
            if (matches) best = Math.min(best, rule.cost + cost(index + rule.pattern.length));
        }
        return best;
    };
    return cost(0);
}

describe("Peephole Optimization", () => {
    it("matches exhaustive rewrite enumeration", () => {
        const last = frames(model).at(-1);
        expect(Number(last?.meta.answer)).toBe(
            bruteForce(model.instructions, model.costs, model.rules),
        );
    });

    it("runs the default instruction stream", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(5);
        expect(Number(all.at(-1)?.meta.answer)).toBeTypeOf("number");
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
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
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
