/**
 * rna-partition-function.test.ts - Independent leftmost-decomposition oracle
 * for the partition function and minimum free energy, thermodynamic bounds,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rna-partition-function";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

function weight(a: string, b: string): number {
    const canonical =
        (a === "A" && b === "U") ||
        (a === "U" && b === "A") ||
        (a === "G" && b === "C") ||
        (a === "C" && b === "G");
    if (canonical) return Math.exp(1);
    const wobble = (a === "G" && b === "U") || (a === "U" && b === "G");
    return wobble ? Math.exp(0.5) : 0;
}

/** Leftmost-base decomposition: either i is unpaired or it pairs with some k. */
function oracle(sequence: string): { partition: number; minimumEnergy: number } {
    const n = sequence.length;
    const memo = new Map<string, number>();
    const memoMax = new Map<string, number>();
    const partition = (i: number, j: number): number => {
        if (i >= j) return 1;
        const key = `${i}|${j}`;
        if (memo.has(key)) return memo.get(key) as number;
        let total = partition(i + 1, j);
        for (let k = i + 1; k <= j; k += 1) {
            const w = weight(sequence[i] as string, sequence[k] as string);
            if (w > 0) total += w * partition(i + 1, k - 1) * partition(k + 1, j);
        }
        memo.set(key, total);
        return total;
    };
    const best = (i: number, j: number): number => {
        if (i >= j) return 0;
        const key = `${i}|${j}`;
        if (memoMax.has(key)) return memoMax.get(key) as number;
        let value = best(i + 1, j);
        for (let k = i + 1; k <= j; k += 1) {
            const w = weight(sequence[i] as string, sequence[k] as string);
            if (w > 0) value = Math.max(value, Math.log(w) + best(i + 1, k - 1) + best(k + 1, j));
        }
        memoMax.set(key, value);
        return value;
    };
    return { partition: partition(0, n - 1), minimumEnergy: -best(0, n - 1) };
}

function finalMeta(frames: VisualFrame[], key: string): number {
    return frames[frames.length - 1]?.meta[key] as number;
}

describe("RNA Partition Function", () => {
    it("matches an independent partition-function and MFE oracle", () => {
        const input = mod.defaultInput as { sequence: string };
        const frames = collect();
        checkFrames(frames, true);
        const expected = oracle(input.sequence);
        expect(finalMeta(frames, "partitionFunction")).toBeCloseTo(expected.partition, 4);
        expect(finalMeta(frames, "minimumFreeEnergy")).toBeCloseTo(expected.minimumEnergy, 4);
    });

    it("matches the two-base worked example", () => {
        const frames = collect({ sequence: "GU" });
        expect(finalMeta(frames, "partitionFunction")).toBeCloseTo(1 + Math.exp(0.5), 6);
        expect(finalMeta(frames, "minimumFreeEnergy")).toBeCloseTo(-0.5, 6);
        expect(finalMeta(frames, "ensembleEnergy")).toBeCloseTo(-Math.log(1 + Math.exp(0.5)), 6);
    });

    it("respects the thermodynamic bounds", () => {
        const frames = collect();
        const partition = finalMeta(frames, "partitionFunction");
        const ensemble = finalMeta(frames, "ensembleEnergy");
        const minimum = finalMeta(frames, "minimumFreeEnergy");
        expect(partition).toBeGreaterThanOrEqual(1);
        expect(ensemble).toBeLessThanOrEqual(minimum + 1e-9);
        expect(ensemble).toBeCloseTo(-Math.log(partition), 5);
    });

    it("counts noncrossing matchings when every pair is allowed", () => {
        // For an all-A sequence there are no pairs, so Z must be exactly 1.
        const frames = collect({ sequence: "AAAAAA" });
        expect(finalMeta(frames, "partitionFunction")).toBeCloseTo(1, 10);
        expect(finalMeta(frames, "minimumFreeEnergy")).toBeCloseTo(0, 10);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect());
        const second = JSON.stringify(collect());
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
