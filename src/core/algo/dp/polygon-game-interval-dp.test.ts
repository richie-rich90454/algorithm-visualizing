/**
 * polygon-game-interval-dp.test.ts - Exhaustive merge-order oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./polygon-game-interval-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Every value reachable by merging values[i..j] in any order. */
function allValues(values: number[], ops: string[], i: number, j: number): number[] {
    if (i === j) return [values[i] ?? 0];
    const out: number[] = [];
    for (let k = i; k < j; k += 1) {
        for (const left of allValues(values, ops, i, k)) {
            for (const right of allValues(values, ops, k + 1, j)) {
                out.push(ops[k] === "*" ? left * right : left + right);
            }
        }
    }
    return out;
}

/** Try removing every edge, then every merge order. */
function bruteForce(values: number[], ops: string[]): number {
    const n = values.length;
    let best = Number.NEGATIVE_INFINITY;
    for (let removed = 0; removed < n; removed += 1) {
        const vals = Array.from({ length: n }, (_, t) => values[(removed + 1 + t) % n] ?? 0);
        const localOps = Array.from({ length: n - 1 }, (_, t) => ops[(removed + 1 + t) % n] ?? "+");
        for (const value of allValues(vals, localOps, 0, n - 1)) {
            best = Math.max(best, value);
        }
    }
    return best;
}

describe("Polygon Game (Interval DP)", () => {
    it("matches exhaustive merge orders", () => {
        const cases: Array<{ values: number[]; ops: string[] }> = [
            { values: [1, 2, 3, 4], ops: ["+", "*", "+", "*"] },
            { values: [-2, 3, -1, 4], ops: ["*", "+", "*", "+"] },
            { values: [2, -3, 4], ops: ["*", "+", "*"] },
            { values: [5, 1, 2, 3, 4], ops: ["+", "+", "*", "+", "*"] },
        ];
        for (const c of cases) {
            const frames = collect(c);
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, JSON.stringify(c)).toBe(bruteForce(c.values, c.ops));
        }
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
