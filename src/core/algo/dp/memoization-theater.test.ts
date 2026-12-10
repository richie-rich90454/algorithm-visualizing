/** memoization-theater.test.ts - Independent call-tree tally, cache behavior, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./memoization-theater";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent naive recursion that records one tally per subproblem. */
function referenceCalls(n: number): number[] {
    const calls = new Array<number>(n + 1).fill(0);
    const visit = (k: number): number => {
        calls[k] = (calls[k] ?? 0) + 1;
        if (k < 2) return k;
        return visit(k - 1) + visit(k - 2);
    };
    visit(n);
    return calls;
}

function referenceFib(n: number): number {
    let previous = 0;
    let current = 1;
    for (let i = 0; i < n; i += 1) {
        [previous, current] = [current, previous + current];
    }
    return previous;
}

describe("Memoization Theater", () => {
    it("tallies the true naive call tree and caches only the root", () => {
        for (const n of [0, 1, 2, 5, 8, 12]) {
            const frames = [...mod.run({ n })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            const bars =
                frames[frames.length - 1]?.entities.map((entity) => Number(entity.value)) ?? [];
            const expected = referenceCalls(n);
            expect(bars).toEqual(expected);
            expect(finalMeta?.["result"]).toBe(referenceFib(n));
            expect(finalMeta?.["totalCalls"]).toBe(expected.reduce((a, b) => a + b, 0));
            expect(finalMeta?.["cacheHits"]).toBe(0);
            expect(finalMeta?.["cachedKeys"]).toBe(1);
        }
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
