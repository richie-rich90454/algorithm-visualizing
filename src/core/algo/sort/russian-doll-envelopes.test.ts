/** russian-doll-envelopes.test.ts - Brute-force correctness, frame shape, termination, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./russian-doll-envelopes";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: quadratic dynamic programming over all pairs, no patience sorting. */
function oracle(pairs: number[][]): number {
    if (pairs.length === 0) return 0;
    const sorted = pairs
        .map(([w, h]) => [w, h] as [number, number])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const dp = sorted.map(() => 1);
    let best = 0;
    for (let i = 0; i < sorted.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
            if (
                (sorted[j]?.[0] as number) < (sorted[i]?.[0] as number) &&
                (sorted[j]?.[1] as number) < (sorted[i]?.[1] as number)
            ) {
                dp[i] = Math.max(dp[i] as number, (dp[j] as number) + 1);
            }
        }
        best = Math.max(best, dp[i] as number);
    }
    return best;
}

function finalChains(frames: ReturnType<typeof collect>): number {
    return Number(frames[frames.length - 1]!.meta.chains ?? -1);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("RussianDollEnvelopes", () => {
    it("matches the quadratic DP oracle on random envelope sets", () => {
        const rnd = seeded(354);
        for (let t = 0; t < 150; t += 1) {
            const n = Math.floor(rnd() * 11);
            const input = Array.from({ length: n }, () => [
                Math.floor(rnd() * 7),
                Math.floor(rnd() * 7),
            ]);
            expect(finalChains(collect(input))).toBe(oracle(input));
        }
    });

    it("handles empty, singleton, duplicate, and nested envelopes", () => {
        expect(finalChains(collect([]))).toBe(0);
        expect(finalChains(collect([[1, 1]]))).toBe(1);
        expect(
            finalChains(
                collect([
                    [2, 3],
                    [2, 3],
                ]),
            ),
        ).toBe(1);
        expect(
            finalChains(
                collect([
                    [2, 3],
                    [3, 4],
                    [4, 5],
                ]),
            ),
        ).toBe(3);
        expect(
            finalChains(
                collect([
                    [5, 5],
                    [1, 1],
                    [3, 3],
                ]),
            ),
        ).toBe(3);
    });

    it("ignores malformed entries", () => {
        expect(finalChains(collect([[1, 2], [3], "x", [4, 5]]))).toBe(2);
    });

    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        frames.forEach((f, index) => {
            expect(f.stepNumber).toBe(index);
            expect(f.description.length).toBeGreaterThanOrEqual(10);
            expect(f.layout).toBe("array");
            expect(f.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(f.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(f.meta).toBeDefined();
            expect(Array.isArray(f.edges)).toBe(true);
            expect(f.entities.length).toBeGreaterThan(0);
            for (const e of f.entities) {
                expect(e.type).toBe("bar");
                expect(e.id).toMatch(/^bar-/);
                expect(typeof e.value).toBe("number");
            }
        });
    });

    it("is deterministic for the same input", () => {
        const project = (input: unknown) =>
            collect(input).map((f) => ({
                step: f.stepNumber,
                description: f.description,
                line: f.codeLineNumber,
                labels: f.entities.map((e) => e.label),
                states: f.entities.map((e) => e.state),
                chains: f.meta.chains,
            }));
        expect(project(mod.defaultInput)).toEqual(project(mod.defaultInput));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });
});
