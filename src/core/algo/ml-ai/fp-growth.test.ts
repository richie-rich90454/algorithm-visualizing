/**
 * fp-growth.test.ts - Brute-force itemset completeness, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./fp-growth";
import type { VisualFrame } from "@/types";

interface Input {
    transactions: string[][];
    minSupport: number;
}

function bruteForce(transactions: string[][], minSupport: number): Map<string, number> {
    const universe = [...new Set(transactions.flat())].sort();
    const result = new Map<string, number>();
    for (let mask = 1; mask < 1 << universe.length; mask += 1) {
        const items = universe.filter((_item, index) => ((mask >> index) & 1) === 1);
        const support = transactions.filter((transaction) =>
            items.every((item) => transaction.includes(item)),
        ).length;
        if (support >= minSupport) {
            result.set(items.join("|"), support);
        }
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["treeNodes"]).toBeTypeOf("number");
        expect(Array.isArray(frame.meta["itemsets"])).toBe(true);
        const itemsets = frame.meta["itemsets"] as string[];
        const supports = frame.meta["itemsetSupports"] as number[];
        expect(itemsets.length).toBe(supports.length);
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("FP-Growth", () => {
    it("finds exactly the frequent itemsets of a brute-force enumeration", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteForce(input.transactions, input.minSupport);
        const final = frames[frames.length - 1]!;
        const keys = final.meta["itemsets"] as string[];
        const supports = final.meta["itemsetSupports"] as number[];
        const found = new Map<string, number>();
        keys.forEach((key, index) => {
            const normalized = key.split("|").sort().join("|");
            expect(found.has(normalized)).toBe(false);
            found.set(normalized, supports[index]!);
        });
        expect(found.size).toBe(expected.size);
        for (const [itemset, support] of expected) {
            expect(found.get(itemset)).toBe(support);
        }
    });

    it("keeps every recorded itemset frequent with the right support", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        for (const frame of frames) {
            const keys = frame.meta["itemsets"] as string[];
            const supports = frame.meta["itemsetSupports"] as number[];
            keys.forEach((key, index) => {
                const items = key.split("|");
                const support = input.transactions.filter((transaction) =>
                    items.every((item) => transaction.includes(item)),
                ).length;
                expect(support).toBe(supports[index]);
                expect(support).toBeGreaterThanOrEqual(input.minSupport);
            });
        }
    });

    it("handles larger minimum support and duplicate items", () => {
        const input: Input = {
            transactions: [
                ["a", "b", "a"],
                ["a", "c"],
                ["a", "b", "c"],
                ["b", "c"],
            ],
            minSupport: 3,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteForce(input.transactions, input.minSupport);
        const final = frames[frames.length - 1]!;
        const keys = final.meta["itemsets"] as string[];
        const supports = final.meta["itemsetSupports"] as number[];
        const found = new Map<string, number>();
        keys.forEach((key, index) => found.set(key.split("|").sort().join("|"), supports[index]!));
        expect(found).toEqual(expected);
    });

    it("counts an itemset once when transactions list items in different orders", () => {
        const input: Input = {
            transactions: [
                ["a", "b"],
                ["b", "a"],
            ],
            minSupport: 2,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const keys = final.meta["itemsets"] as string[];
        const supports = final.meta["itemsetSupports"] as number[];
        const found = new Map<string, number>();
        keys.forEach((key, index) => {
            const normalized = key.split("|").sort().join("|");
            expect(found.has(normalized)).toBe(false);
            found.set(normalized, supports[index]!);
        });
        expect(found).toEqual(bruteForce(input.transactions, input.minSupport));
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const b = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(a).toEqual(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
