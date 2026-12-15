/**
 * domb-numbers.test.ts - Independent exact-integer sum oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./domb-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function binom(n: number, k: number): bigint {
    if (k < 0 || k > n) return 0n;
    let result = 1n;
    for (let i = 0; i < k; i += 1) {
        result = (result * BigInt(n - i)) / BigInt(i + 1);
    }
    return result;
}

/** Independent oracle: the defining sum, evaluated with exact integers. */
function directDomb(m: number): bigint {
    let total = 0n;
    for (let k = 0; k <= m; k += 1) {
        const a = binom(m, k);
        total += a * a * binom(2 * k, k) * binom(2 * (m - k), m - k);
    }
    return total;
}

describe("Domb Numbers", () => {
    it("matches the exact defining sum", () => {
        for (let n = 0; n <= 8; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(BigInt(last?.meta["answer"] as number)).toBe(directDomb(n));
            const sequence = last?.meta["sequence"] as number[];
            for (let m = 0; m <= n; m += 1) {
                expect(BigInt(sequence[m] ?? 0)).toBe(directDomb(m));
            }
        }
    });

    it("starts with the known values 1, 4, 28, 256", () => {
        const sequence = collect({ n: 3 }).at(-1)?.meta["sequence"] as number[];
        expect(sequence).toEqual([1, 4, 28, 256]);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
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
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
