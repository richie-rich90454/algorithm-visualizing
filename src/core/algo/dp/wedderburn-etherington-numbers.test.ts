/**
 * wedderburn-etherington-numbers.test.ts - Canonical tree enumeration,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./wedderburn-etherington-numbers";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Generate every unordered binary tree as a canonical sorted string. */
function enumerate(leaves: number, memo: Map<number, Set<string>>): Set<string> {
    const cached = memo.get(leaves);
    if (cached) return cached;
    if (leaves === 1) {
        const single = new Set(["L"]);
        memo.set(1, single);
        return single;
    }
    const trees = new Set<string>();
    for (let i = 1; i <= Math.floor(leaves / 2); i += 1) {
        const j = leaves - i;
        for (const a of enumerate(i, memo)) {
            for (const b of enumerate(j, memo)) {
                const pair = [a, b].sort();
                trees.add(`(${pair[0]}|${pair[1]})`);
            }
        }
    }
    memo.set(leaves, trees);
    return trees;
}

describe("WedderburnEtheringtonNumbers", () => {
    it("matches canonical enumeration and the known sequence", () => {
        const known = [0, 1, 1, 1, 2, 3, 6, 11, 23, 46, 98, 207];
        const memo = new Map<number, Set<string>>();
        for (let n = 1; n < known.length; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.value).toBe(enumerate(n, memo).size);
            expect(last?.meta.value).toBe(known[n]);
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
