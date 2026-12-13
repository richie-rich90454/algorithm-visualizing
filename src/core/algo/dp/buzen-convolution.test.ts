/**
 * buzen-convolution.test.ts – Convolution DP checked against brute force.
 *
 * Oracle: enumerate every population vector (composition of N into K parts)
 * and add the product of D[k]^n_k directly.
 */

import { describe, expect, it } from "vitest";
import mod from "./buzen-convolution";

function compositions(total: number, parts: number): number[][] {
    if (parts === 1) return [[total]];
    const result: number[][] = [];
    for (let first = 0; first <= total; first += 1) {
        for (const rest of compositions(total - first, parts - 1)) {
            result.push([first, ...rest]);
        }
    }
    return result;
}

function bruteNormalization(demands: number[], customers: number): number {
    let sum = 0;
    for (const state of compositions(customers, demands.length)) {
        let weight = 1;
        state.forEach((count, k) => {
            weight *= Math.pow(demands[k] ?? 0, count);
        });
        sum += weight;
    }
    return sum;
}

function collect(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function finalNormalization(input: unknown = mod.defaultInput): number {
    const frames = collect(input);
    const last = frames[frames.length - 1];
    return (last?.meta.normalization as number) ?? -1;
}

describe("BuzenConvolution", () => {
    it("matches the product-form sum on the default input", () => {
        expect(finalNormalization()).toBeCloseTo(bruteNormalization([1, 2, 3], 3), 10);
    });

    it("matches the product-form sum on several small networks", () => {
        const cases: Array<{ demands: number[]; customers: number }> = [
            { demands: [2], customers: 4 },
            { demands: [1, 1], customers: 3 },
            { demands: [2, 3, 1], customers: 4 },
            { demands: [0.5, 1.5], customers: 5 },
            { demands: [4, 2, 1, 3], customers: 3 },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            expect(last?.meta.normalization).toBeCloseTo(
                bruteNormalization(testCase.demands, testCase.customers),
                8,
            );
        }
    });

    it("emits cell entities with row and column metadata", () => {
        for (const frame of collect()) {
            expect(frame.layout).toBe("grid");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata.row).toBe("number");
                expect(typeof entity.metadata.col).toBe("number");
            }
        }
    });

    it("terminates after finitely many frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const declared = new Set((mod.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(declared);
    });
});
