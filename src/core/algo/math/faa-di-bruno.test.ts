/** Faà di Bruno against a Bell-polynomial recurrence, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./faa-di-bruno";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

const BELL = [1, 1, 2, 5, 15, 52, 203];

function binom(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - i + 1)) / i;
    return result;
}

/** Partial Bell polynomial by the recurrence, an independent route from partition enumeration. */
function partialBell(n: number, k: number, x: number[]): number {
    if (k === 0) return n === 0 ? 1 : 0;
    if (n === 0) return 0;
    let sum = 0;
    for (let j = 0; j <= n - k; j += 1) {
        sum += binom(n - 1, j) * partialBell(n - 1 - j, k - 1, x) * (x[j] ?? 0);
    }
    return sum;
}

function expectedTotal(n: number, x: number[], f: number): number {
    let total = 0;
    for (let k = 1; k <= n; k += 1) total += f * partialBell(n, k, x);
    return total;
}

describe("Faà di Bruno Formula", () => {
    it("counts the Bell partitions for each n", () => {
        for (let n = 1; n <= 6; n += 1) {
            const final = frames({ n }).at(-1) as VisualFrame;
            expect(final.meta["partitions"]).toBe(BELL[n]);
        }
    });

    it("matches the Bell-polynomial recurrence on the default example", () => {
        const n = 4;
        const g = [5, 12, 24, 24];
        const final = frames({ n }).at(-1) as VisualFrame;
        expect(final.meta["result"] as number).toBeCloseTo(expectedTotal(n, g, Math.exp(2)), 9);
    });

    it("matches the recurrence for every n up to 6", () => {
        const g = [5, 12, 24, 24, 0, 0];
        for (let n = 1; n <= 6; n += 1) {
            const final = frames({ n }).at(-1) as VisualFrame;
            const got = final.meta["result"] as number;
            const want = expectedTotal(n, g, Math.exp(2));
            expect(Math.abs(got - want) / Math.max(1, Math.abs(want))).toBeLessThan(1e-12);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
