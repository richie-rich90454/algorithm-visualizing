/**
 * diet-problem-dp.test.ts - Diet Problem.
 *
 * The oracle enumerates every bounded multiset of servings and keeps the
 * cheapest one that meets both requirements, independently of the module DP.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./diet-problem-dp";

interface Food {
    name: string;
    cost: number;
    nutrients: [number, number];
}

interface DietInput {
    foods: Food[];
    requirements: [number, number];
}

/** Exhaustive search over serving counts, bounded well above any optimum. */
function oracle(input: DietInput): number {
    const [r0, r1] = input.requirements;
    const bound = Math.max(r0, r1) + 2;
    let best = Number.POSITIVE_INFINITY;
    const walk = (index: number, n0: number, n1: number, cost: number): void => {
        if (index === input.foods.length) {
            if (n0 >= r0 && n1 >= r1) best = Math.min(best, cost);
            return;
        }
        const food = input.foods[index]!;
        for (let count = 0; count <= bound; count += 1) {
            walk(index + 1, n0 + count * food.nutrients[0], n1 + count * food.nutrients[1], cost + count * food.cost);
        }
    };
    walk(0, 0, 0, 0);
    return best === Number.POSITIVE_INFINITY ? -1 : best;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shape(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThanOrEqual(2);
    fs.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber ?? pc.length).toBeLessThan(pc.length);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(fs.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < pc.length; line += 1) expect(used.has(line)).toBe(true);
}

const DEFAULT_INPUT = mod.defaultInput as DietInput;

const CASES: DietInput[] = [
    { foods: DEFAULT_INPUT.foods, requirements: [4, 4] },
    {
        foods: [
            { name: "Rice", cost: 2, nutrients: [3, 0] },
            { name: "Lentils", cost: 1, nutrients: [0, 2] },
        ],
        requirements: [5, 3],
    },
    { foods: [{ name: "Candy", cost: 1, nutrients: [1, 0] }], requirements: [2, 2] },
    { foods: [{ name: "Water", cost: 1, nutrients: [0, 0] }], requirements: [0, 0] },
];

describe("DietProblemDP", () => {
    it("matches the exhaustive serving oracle", () => {
        for (const input of CASES) {
            const fs = frames(input);
            shape(fs);
            expect(fs[fs.length - 1]?.meta["answer"]).toBe(oracle(input));
        }
    });

    it("reports an infeasible diet explicitly", () => {
        const fs = frames(CASES[2]!);
        expect(fs[fs.length - 1]?.meta["answer"]).toBe(-1);
    });

    it("reconstructs a plan whose cost equals the optimum", () => {
        const input = CASES[0]!;
        const fs = frames(input);
        const final = fs[fs.length - 1]!;
        const servings = final.meta["servings"] as number[];
        const cost = servings.reduce((sum, count, index) => sum + count * (input.foods[index]?.cost ?? 0), 0);
        const covered = input.foods.reduce<[number, number]>(
            (total, food, index) => [
                total[0] + (servings[index] ?? 0) * food.nutrients[0],
                total[1] + (servings[index] ?? 0) * food.nutrients[1],
            ],
            [0, 0],
        );
        expect(cost).toBe(final.meta["answer"]);
        expect(covered[0]).toBeGreaterThanOrEqual(input.requirements[0]);
        expect(covered[1]).toBeGreaterThanOrEqual(input.requirements[1]);
    });

    it("is deterministic and terminates", () => {
        expect(frames(mod.defaultInput)).toEqual(frames(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
