/**
 * lah-numbers.test.ts - Closed-form cross-check, frame shape, termination,
 * and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lah-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function factorial(n: number): number {
    let result = 1;
    for (let i = 2; i <= n; i += 1) result *= i;
    return result;
}

function choose(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    return factorial(n) / (factorial(k) * factorial(n - k));
}

/** Independent closed form: L(n,k) = C(n-1,k-1) * n! / k!. */
function lahClosed(n: number, k: number): number {
    if (n === 0 && k === 0) return 1;
    if (k < 1 || k > n) return 0;
    return choose(n - 1, k - 1) * (factorial(n) / factorial(k));
}

describe("LahNumbers", () => {
    it("matches the closed form for every triangle entry", () => {
        for (let n = 0; n <= 8; n += 1) {
            const frames = collect({ n, k: 0 });
            const last = frames[frames.length - 1];
            const row = (last?.entities ?? []).filter((e) => e.metadata.row === n);
            expect(row.length).toBe(n + 1);
            for (let k = 0; k <= n; k += 1) {
                expect(Number(row[k]?.value)).toBe(lahClosed(n, k));
            }
        }
    });

    it("reports the requested entry", () => {
        const frames = collect({ n: 6, k: 3 });
        const last = frames[frames.length - 1];
        expect(last?.meta.answer).toBe(lahClosed(6, 3));
        expect(last?.meta.answer).toBe(1200);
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
            expect(frame.description.length).toBeGreaterThan(0);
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
