/**
 * permutation-entropy.test.ts - Brute-force oracle and frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./permutation-entropy";
import type { VisualFrame } from "@/types";

function factorial(value: number): number {
    let product = 1;
    for (let i = 2; i <= value; i += 1) {
        product *= i;
    }
    return product;
}

/** Brute-force Bandt-Pompe entropy from an explicit pattern map. */
function bruteForce(data: number[], order: number, delay: number): {
    entropy: number;
    counts: number[];
} {
    const counts = new Map<string, number>();
    const windows = Math.max(0, data.length - (order - 1) * delay);
    for (let window = 0; window < windows; window += 1) {
        const values = Array.from({ length: order }, (_, j) => data[window + j * delay] ?? 0);
        const pattern = Array.from({ length: order }, (_, i) => i).sort((a, b) => {
            const difference = (values[a] ?? 0) - (values[b] ?? 0);
            return difference !== 0 ? difference : a - b;
        });
        const key = pattern.join(",");
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
    let entropy = 0;
    for (const count of counts.values()) {
        const p = count / total;
        entropy -= p * Math.log(p);
    }
    const denominator = order > 1 ? Math.log(factorial(order)) : 0;
    return {
        entropy: denominator > 0 ? entropy / denominator : 0,
        counts: [...counts.values()].sort((a, b) => a - b),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const seenLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        if (typeof frame.codeLineNumber === "number") {
            seenLines.add(frame.codeLineNumber);
        }
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seenLines.has(line)).toBe(true);
    }
}

describe("Permutation Entropy", () => {
    it("matches a brute-force pattern count and entropy", () => {
        const input = mod.defaultInput as { data: number[]; order: number; delay: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const oracle = bruteForce(input.data, input.order, input.delay);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(Number(finalMeta?.["entropy"])).toBeCloseTo(oracle.entropy, 10);
        const counts = finalMeta?.["counts"] as number[];
        expect([...counts].filter((count) => count > 0).sort((a, b) => a - b)).toEqual(oracle.counts);
    });

    it("scores a monotone series as zero and stays in [0, 1]", () => {
        const monotone = [...mod.run({ data: [1, 2, 3, 4, 5, 6, 7], order: 3, delay: 1 })];
        expect(Number(monotone[monotone.length - 1]?.meta["entropy"])).toBeCloseTo(0, 12);
        const noisy = [...mod.run({
            data: [5, 1, 9, 3, 7, 2, 8, 4, 6, 0, 11, 10],
            order: 3,
            delay: 1,
        })];
        const entropy = Number(noisy[noisy.length - 1]?.meta["entropy"]);
        expect(entropy).toBeGreaterThanOrEqual(0);
        expect(entropy).toBeLessThanOrEqual(1);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
