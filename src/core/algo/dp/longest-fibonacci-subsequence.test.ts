/**
 * longest-fibonacci-subsequence.test.ts - Subset enumeration oracle, frame
 * shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./longest-fibonacci-subsequence";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Try every subsequence and keep the longest Fibonacci-like one. */
function brute(arr: number[]): number {
    const n = arr.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const sub: number[] = [];
        for (let i = 0; i < n; i += 1) if (mask & (1 << i)) sub.push(arr[i] as number);
        if (sub.length < 3) continue;
        let ok = true;
        for (let i = 2; i < sub.length; i += 1) {
            if ((sub[i] as number) !== (sub[i - 1] as number) + (sub[i - 2] as number)) {
                ok = false;
                break;
            }
        }
        if (ok) best = Math.max(best, sub.length);
    }
    return best;
}

describe("Longest Fibonacci Subsequence", () => {
    it("matches subset enumeration on small arrays", () => {
        const cases = [
            [1, 2, 3, 4, 5, 6, 7, 8],
            [1, 3, 7, 11, 12, 14, 18],
            [2, 4, 7, 11, 18, 29],
            [1, 1, 2, 3, 5, 8],
            [5, 4, 3, 2, 1],
        ];
        for (const arr of cases) {
            const frames = collect({ array: arr });
            const last = frames[frames.length - 1];
            expect(last?.meta.best).toBe(brute(arr));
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
