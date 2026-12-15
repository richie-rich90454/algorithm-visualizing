/**
 * brackets-sequence-interval-dp.test.ts - Independent supersequence oracle,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./brackets-sequence-interval-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Every balanced parenthesis string of length 2m. */
function balancedStrings(m: number): string[] {
    const out: string[] = [];
    const build = (prefix: string, open: number, close: number): void => {
        if (prefix.length === 2 * m) {
            out.push(prefix);
            return;
        }
        if (open < m) build(`${prefix}(`, open + 1, close);
        if (close < open) build(`${prefix})`, open, close + 1);
    };
    build("", 0, 0);
    return out;
}

/** True when target is a subsequence of source. */
function isSubsequence(target: string, source: string): boolean {
    let at = 0;
    for (const ch of source) {
        if (ch === target[at]) at += 1;
    }
    return at === target.length;
}

/**
 * Independent oracle: the smallest number of insertions is the shortest
 * balanced supersequence length minus the original length.
 */
function shortestBalancedSuperset(seq: string): number {
    const n = seq.length;
    for (let length = n + (n % 2); length <= 2 * n; length += 2) {
        const candidates = balancedStrings(length / 2);
        if (candidates.some((candidate) => isSubsequence(seq, candidate))) {
            return length - n;
        }
    }
    return n;
}

describe("Brackets Sequence (Interval DP)", () => {
    it("matches the shortest balanced supersequence oracle", () => {
        const cases = ["()", "((", "())(", ")(", "(((", "())()", "())(()", "))))"];
        for (const sequence of cases) {
            const frames = collect({ sequence });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, sequence).toBe(shortestBalancedSuperset(sequence));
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
