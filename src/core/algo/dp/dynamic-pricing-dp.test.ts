/**
 * dynamic-pricing-dp.test.ts - Exhaustive policy enumeration cross-check,
 * frame shape, full pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./dynamic-pricing-dp";

interface Model {
    inventory: number;
    periods: number;
    prices: number[];
    demand: number[];
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Exact value of one deterministic policy: price per (period, inventory). */
function evaluate(policy: number[], model: Model): number {
    const { inventory, periods, prices, demand } = model;
    const value = Array.from({ length: periods + 1 }, () => new Array<number>(inventory + 1).fill(0));
    for (let t = periods - 1; t >= 0; t -= 1) {
        for (let i = 0; i <= inventory; i += 1) {
            if (i === 0) {
                value[t]![0] = 0;
                continue;
            }
            const pIdx = policy[t * inventory + (i - 1)] ?? 0;
            const price = prices[pIdx] ?? 0;
            const q = demand[pIdx] ?? 0;
            value[t]![i] = q * (price + (value[t + 1]?.[i - 1] ?? 0)) + (1 - q) * (value[t + 1]?.[i] ?? 0);
        }
    }
    return value[0]?.[inventory] ?? 0;
}

/** Independent oracle: enumerate every deterministic policy. */
function brute(model: Model): number {
    const states = model.periods * model.inventory;
    const total = Math.pow(Math.max(1, model.prices.length), states);
    const policy = new Array<number>(states).fill(0);
    let best = -Infinity;
    for (let code = 0; code < total; code += 1) {
        let x = code;
        for (let s = 0; s < states; s += 1) {
            policy[s] = x % model.prices.length;
            x = Math.floor(x / model.prices.length);
        }
        best = Math.max(best, evaluate(policy, model));
    }
    return best;
}

function answer(model: Model): number {
    const frames = collect(model);
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("DynamicPricingDp", () => {
    const cases: Model[] = [
        { inventory: 1, periods: 2, prices: [4, 6], demand: [0.8, 0.5] },
        { inventory: 2, periods: 2, prices: [4, 6], demand: [0.8, 0.5] },
        { inventory: 1, periods: 3, prices: [4, 6, 8], demand: [0.8, 0.5, 0.2] },
        { inventory: 2, periods: 3, prices: [4, 6], demand: [0.8, 0.5] },
        { inventory: 2, periods: 3, prices: [4, 6, 8], demand: [0.8, 0.5, 0.2] },
        { inventory: 2, periods: 4, prices: [4, 6], demand: [0.8, 0.5] },
        { inventory: 0, periods: 3, prices: [4, 6], demand: [0.8, 0.5] },
        { inventory: 2, periods: 0, prices: [4, 6], demand: [0.8, 0.5] },
        mod.defaultInput as Model,
    ];

    it("matches exhaustive policy enumeration", () => {
        for (const model of cases) {
            expect(answer(model)).toBeCloseTo(brute(model), 9);
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
