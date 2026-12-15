/**
 * multiple-choice-knapsack-dp.test.ts - Exhaustive choice enumeration as an
 * independent oracle, plus frame shape, line coverage, termination, and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multiple-choice-knapsack-dp";

type Group = Array<[number, number]>;

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate skip or one item per group, keeping the best feasible value. */
function brute(groups: Group[], capacity: number): number {
    let best = 0;
    const walk = (group: number, weight: number, value: number): void => {
        if (group === groups.length) {
            best = Math.max(best, value);
            return;
        }
        walk(group + 1, weight, value);
        for (const [itemWeight, itemValue] of groups[group] ?? []) {
            if (weight + itemWeight <= capacity) walk(group + 1, weight + itemWeight, value + itemValue);
        }
    };
    walk(0, 0, 0);
    return best;
}

describe("Multiple-Choice Knapsack (DP)", () => {
    it("matches exhaustive choice enumeration and returns a feasible witness", () => {
        const cases = [
            {
                groups: [
                    [
                        [2, 3],
                        [3, 4],
                        [4, 5],
                    ],
                    [
                        [1, 2],
                        [2, 4],
                    ],
                    [
                        [3, 6],
                        [4, 7],
                    ],
                ] as Group[],
                capacity: 6,
            },
            { groups: [[[1, 1]], [[2, 5], [1, 2]]] as Group[], capacity: 2 },
            { groups: [[[5, 9]], [[5, 9]]] as Group[], capacity: 4 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            const answer = Number(last?.meta.answer);
            expect(answer).toBeCloseTo(brute(settings.groups, settings.capacity), 9);
            const chosen = last?.meta.chosen as number[];
            expect(chosen).toHaveLength(settings.groups.length);
            let weight = 0;
            let value = 0;
            chosen.forEach((item, group) => {
                if (item < 0) return;
                const [w, v] = settings.groups[group]?.[item] as [number, number];
                weight += w;
                value += v;
            });
            expect(weight).toBeLessThanOrEqual(settings.capacity);
            expect(value).toBeCloseTo(answer, 9);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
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
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
