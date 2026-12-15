/**
 * minimum-days-to-eat-n-oranges.test.ts - Independent descending shortest-path
 * oracle, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-days-to-eat-n-oranges";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Shortest-path over counts in descending order. Every move goes to a smaller
 * count, so once a count is processed its distance is final.
 */
function oracle(n: number): number {
    const dist = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
    dist[n] = 0;
    for (let value = n; value >= 1; value -= 1) {
        const current = dist[value] ?? Number.POSITIVE_INFINITY;
        if (current === Number.POSITIVE_INFINITY) continue;
        dist[value - 1] = Math.min(dist[value - 1] ?? Number.POSITIVE_INFINITY, current + 1);
        if (value % 2 === 0) {
            dist[value / 2] = Math.min(dist[value / 2] ?? Number.POSITIVE_INFINITY, current + 1);
        }
        if (value % 3 === 0) {
            dist[value / 3] = Math.min(dist[value / 3] ?? Number.POSITIVE_INFINITY, current + 1);
        }
    }
    return dist[0] ?? 0;
}

describe("Minimum Number of Days to Eat N Oranges", () => {
    it("matches the descending shortest-path oracle", () => {
        for (let n = 0; n <= 15; n += 1) {
            const frames = collect({ n });
            const last = frames[frames.length - 1];
            expect(last?.meta.answer, String(n)).toBe(oracle(n));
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
