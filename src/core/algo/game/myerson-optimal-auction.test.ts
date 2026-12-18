/**
 * myerson-optimal-auction.test.ts - Exhaustive threshold-mechanism oracle,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./myerson-optimal-auction";
import type { VisualFrame } from "@/types";

interface RawBidder {
    name?: string;
    values?: number[];
    weights?: number[];
}

function normalizeBidder(item: RawBidder): { values: number[]; probs: number[] } {
    const values: number[] = [];
    const weights: number[] = [];
    const raw = item.values && item.values.length > 0 ? item.values.slice(0, 6) : [1];
    raw.forEach((value, index) => {
        const v = typeof value === "number" && value > 0 ? value : index + 1;
        const w =
            item.weights && typeof item.weights[index] === "number" && item.weights[index]! > 0
                ? item.weights[index]!
                : 1;
        const existing = values.indexOf(v);
        if (existing >= 0) weights[existing] = weights[existing]! + w;
        else {
            values.push(v);
            weights.push(w);
        }
    });
    const order = values.map((_, index) => index).sort((a, b) => values[a]! - values[b]!);
    const sortedValues = order.map((index) => values[index]!);
    const sortedWeights = order.map((index) => weights[index]!);
    const total = sortedWeights.reduce((sum, w) => sum + w, 0);
    return { values: sortedValues, probs: sortedWeights.map((w) => w / total) };
}

function checkFrames(frames: VisualFrame[], bidders: number, values: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(bidders + 1);
        expect(frame.meta["cols"]).toBe(Math.max(4, values));
    });
}

function decode(code: number, base: number, length: number): number[] {
    const digits: number[] = [];
    let rest = code;
    for (let index = 0; index < length; index += 1) {
        digits.push(rest % base);
        rest = Math.floor(rest / base);
    }
    return digits;
}

/** Brute force over every monotone threshold mechanism for two bidders. */
function bruteForce(
    a: { values: number[]; probs: number[] },
    b: { values: number[]; probs: number[] },
): number {
    const mA = a.values.length;
    const mB = b.values.length;
    let best = 0;
    for (let codeA = 0; codeA < (mA + 1) ** mB; codeA += 1) {
        const tA = decode(codeA, mA + 1, mB);
        for (let codeB = 0; codeB < (mB + 1) ** mA; codeB += 1) {
            const tB = decode(codeB, mB + 1, mA);
            let feasible = true;
            for (let i = 0; i < mA && feasible; i += 1) {
                for (let j = 0; j < mB; j += 1) {
                    if (i >= (tA[j] ?? mA) && j >= (tB[i] ?? mB)) {
                        feasible = false;
                        break;
                    }
                }
            }
            if (!feasible) continue;
            let revenue = 0;
            for (let i = 0; i < mA; i += 1) {
                for (let j = 0; j < mB; j += 1) {
                    const probability = a.probs[i]! * b.probs[j]!;
                    if (i >= (tA[j] ?? mA)) revenue += probability * a.values[tA[j]!]!;
                    else if (j >= (tB[i] ?? mB)) revenue += probability * b.values[tB[i]!]!;
                }
            }
            best = Math.max(best, revenue);
        }
    }
    return best;
}

function finalMeta(input: unknown, bidders: number, values: number): Record<string, unknown> {
    const frames = [...mod.run(input)];
    checkFrames(frames, bidders, values);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("Myerson Optimal Auction", () => {
    it("matches exhaustive threshold search on the default asymmetric case", () => {
        const input = mod.defaultInput as { bidders: RawBidder[] };
        const meta = finalMeta(input, 2, 5);
        const a = normalizeBidder(input.bidders[0]!);
        const b = normalizeBidder(input.bidders[1]!);
        expect(meta["revenue"] as number).toBeCloseTo(bruteForce(a, b), 9);
    });

    it("matches exhaustive search on a symmetric uniform case", () => {
        const input = {
            bidders: [
                { name: "A", values: [1, 2, 3, 4] },
                { name: "B", values: [1, 2, 3, 4] },
            ],
        };
        const meta = finalMeta(input, 2, 4);
        const a = normalizeBidder(input.bidders[0]!);
        const b = normalizeBidder(input.bidders[1]!);
        expect(meta["revenue"] as number).toBeCloseTo(bruteForce(a, b), 9);
    });

    it("uses the optimal reserve for a single bidder", () => {
        const input = { bidders: [{ name: "A", values: [1, 2, 3] }] };
        const meta = finalMeta(input, 1, 4);
        // Reserve 2 earns 2/3 * 2 = 4/3, better than selling always at expected 2.
        expect(meta["revenue"] as number).toBeCloseTo(4 / 3, 9);
    });

    it("references every pseudocode line in the default run", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
            mod.pseudocode?.length ?? 0,
        );
    });

    it("is deterministic across runs", () => {
        const first = finalMeta(mod.defaultInput, 2, 5);
        const second = finalMeta(mod.defaultInput, 2, 5);
        expect(first["revenue"]).toBe(second["revenue"]);
        expect(first["profile"]).toEqual(second["profile"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
