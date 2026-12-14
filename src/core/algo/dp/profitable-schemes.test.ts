/**
 * profitable-schemes.test.ts - Subset enumeration oracle, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./profitable-schemes";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

interface Case {
    n: number;
    minProfit: number;
    group: number[];
    profit: number[];
}

/** Try every subset of crimes and count the feasible ones. */
function oracle({ n, minProfit, group, profit }: Case): number {
    let count = 0;
    for (let mask = 0; mask < 1 << group.length; mask += 1) {
        let members = 0;
        let earned = 0;
        for (let i = 0; i < group.length; i += 1) {
            if (mask & (1 << i)) {
                members += group[i] ?? 0;
                earned += profit[i] ?? 0;
            }
        }
        if (members <= n && earned >= minProfit) count += 1;
    }
    return count;
}

describe("Profitable Schemes", () => {
    it("matches subset enumeration", () => {
        const cases: Case[] = [
            { n: 5, minProfit: 3, group: [2, 2], profit: [2, 3] },
            { n: 10, minProfit: 5, group: [2, 3, 5], profit: [6, 7, 8] },
            { n: 5, minProfit: 3, group: [2], profit: [2] },
            { n: 1, minProfit: 1, group: [1], profit: [1] },
            { n: 0, minProfit: 0, group: [1], profit: [1] },
            { n: 3, minProfit: 0, group: [1, 1], profit: [0, 0] },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer).toBe(oracle(testCase));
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
            expect(Array.isArray(frame.edges)).toBe(true);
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
