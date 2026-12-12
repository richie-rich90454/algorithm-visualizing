/**
 * bpr-matrix-factorization.test.ts - Independent AUC oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bpr-matrix-factorization";
import type { VisualFrame } from "@/types";

interface Input {
    interactions: Array<[number, number]>;
    users: number;
    items: number;
}

/** Recompute the ranking AUC directly from the reported factor tables. */
function referenceAuc(input: Input, userFactors: number[][], itemFactors: number[][], itemBias: number[]): number {
    const dot = (a: number[], b: number[]): number => a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
    const score = (user: number, item: number): number => dot(userFactors[user] ?? [], itemFactors[item] ?? []) + (itemBias[item] ?? 0);
    const positives = new Map<number, Set<number>>();
    for (const [user, item] of input.interactions) {
        if (!positives.has(user)) positives.set(user, new Set());
        positives.get(user)!.add(item);
    }
    let wins = 0;
    let total = 0;
    for (let user = 0; user < input.users; user += 1) {
        for (const positive of positives.get(user) ?? []) {
            for (let item = 0; item < input.items; item += 1) {
                if (positives.get(user)?.has(item)) continue;
                total += 1;
                const diff = score(user, positive) - score(user, item);
                wins += diff > 0 ? 1 : diff === 0 ? 0.5 : 0;
            }
        }
    }
    return total > 0 ? wins / total : 0.5;
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(cells);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(cells);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BPR Matrix Factorization", () => {
    it("reports an AUC consistent with its own factor tables", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.users * input.items);
        const final = frames[frames.length - 1]!.meta;
        const userFactors = final["userFactors"] as number[][];
        const itemFactors = final["itemFactors"] as number[][];
        const itemBias = final["itemBias"] as number[];
        expect(userFactors.length).toBe(input.users);
        expect(itemFactors.length).toBe(input.items);
        const expected = referenceAuc(input, userFactors, itemFactors, itemBias);
        expect(Number(final["auc"])).toBeCloseTo(expected, 12);
        expect(expected).toBeGreaterThanOrEqual(0.5);
    });

    it("improves the ranking over the untrained model", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const firstAuc = Number(frames[0]!.meta["auc"] ?? 0.5);
        const finalAuc = Number(frames[frames.length - 1]!.meta["auc"]);
        expect(finalAuc).toBeGreaterThanOrEqual(firstAuc);
    });

    it("covers every pseudocode line", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(seen.size).toBe(mod.pseudocode?.length ?? 0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
