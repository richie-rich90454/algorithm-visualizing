/**
 * nash-welfare-allocation.test.ts - Brute-force oracle and frame checks.
 *
 * The oracle enumerates every allocation independently, scores the product,
 * and applies the same lexicographic tie-break the module documents.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./nash-welfare-allocation";

const input = mod.defaultInput as {
    agents: Array<{ name: string }>;
    items: Array<{ name: string }>;
    utilities: number[][];
};

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function oracle(): { value: number; assignment: number[] } {
    const n = input.agents.length;
    const m = input.items.length;
    let bestValue = -1;
    let bestAssignment: number[] = [];
    const current = new Array<number>(m).fill(0);
    const visit = (item: number): void => {
        if (item === m) {
            const sums = new Array<number>(n).fill(0);
            current.forEach((agent, index) => {
                sums[agent] = (sums[agent] ?? 0) + (input.utilities[agent]?.[index] ?? 0);
            });
            const value = sums.reduce((result, sum) => result * sum, 1);
            let better = value > bestValue;
            if (value === bestValue) {
                for (let i = 0; i < m; i += 1) {
                    const a = current[i] ?? 0;
                    const b = bestAssignment[i] ?? 0;
                    if (a !== b) {
                        better = a < b;
                        break;
                    }
                }
            }
            if (better) {
                bestValue = value;
                bestAssignment = [...current];
            }
            return;
        }
        for (let agent = 0; agent < n; agent += 1) {
            current[item] = agent;
            visit(item + 1);
        }
    };
    visit(0);
    return { value: bestValue, assignment: bestAssignment };
}

describe("NashWelfareAllocation", () => {
    it("matches the brute-force maximum Nash welfare oracle", () => {
        const expected = oracle();
        const final = drain().at(-1) as VisualFrame;
        expect(Number(final.meta.bestValue)).toBe(expected.value);
        expect((final.meta.bestAssignment as number[]).map(Number)).toEqual(expected.assignment);
    });

    it("never reports an incumbent above the oracle and keeps it feasible", () => {
        const expected = oracle();
        for (const frame of drain()) {
            expect(Number(frame.meta.bestValue)).toBeLessThanOrEqual(expected.value);
            const assignment = (frame.meta.bestAssignment as number[]).map(Number);
            if (assignment.length === 0) continue;
            expect(assignment.length).toBe(input.items.length);
            const sums = new Array<number>(input.agents.length).fill(0);
            assignment.forEach((agent, item) => {
                sums[agent] = (sums[agent] ?? 0) + (input.utilities[agent]?.[item] ?? 0);
            });
            const value = sums.reduce((result, sum) => result * sum, 1);
            expect(value).toBe(Number(frame.meta.bestValue));
        }
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
