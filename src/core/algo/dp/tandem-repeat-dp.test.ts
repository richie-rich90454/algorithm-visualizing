/**
 * tandem-repeat-dp.test.ts - Block-by-block brute force as an independent
 * oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tandem-repeat-dp";

interface Repeat {
    copies: number;
    start: number;
    period: number;
    span: number;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function better(a: Repeat, b: Repeat): boolean {
    if (a.copies !== b.copies) return a.copies > b.copies;
    if (a.span !== b.span) return a.span > b.span;
    if (a.start !== b.start) return a.start < b.start;
    return a.period < b.period;
}

/** Compare adjacent blocks directly for every start and period. */
function brute(text: string): Repeat | null {
    const n = text.length;
    let best: Repeat | null = null;
    for (let period = 1; period <= Math.floor(n / 2); period += 1) {
        for (let start = 0; start + 2 * period <= n; start += 1) {
            let copies = 1;
            while (start + (copies + 1) * period <= n) {
                let equal = true;
                for (let offset = 0; offset < period; offset += 1) {
                    if (text[start + offset] !== text[start + copies * period + offset]) {
                        equal = false;
                        break;
                    }
                }
                if (!equal) break;
                copies += 1;
            }
            if (copies >= 2) {
                const candidate: Repeat = { copies, start, period, span: copies * period };
                if (best === null || better(candidate, best)) best = candidate;
            }
        }
    }
    return best;
}

describe("Longest Tandem Repeat", () => {
    it("matches brute force on several strings", () => {
        for (const text of ["ATATATCGATAT", "ABABABAB", "AAAAA", "ABCABCABCX", "ABCDEFG", "XYXYXZXYXY"]) {
            const expected = brute(text);
            const last = frames({ text }).at(-1);
            expect(Number(last?.meta.answer)).toBe(expected?.copies ?? 0);
            expect(Number(last?.meta.bestStart)).toBe(expected?.start ?? 0);
            expect(Number(last?.meta.bestPeriod)).toBe(expected?.period ?? 0);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(10);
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
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
