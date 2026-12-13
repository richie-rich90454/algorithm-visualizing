/**
 * checkpoint-interval-dp.test.ts - Exhaustive composition search as an
 * independent oracle, plus frame shape, line coverage, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./checkpoint-interval-dp";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function expectedSegment(work: number, lambda: number, recovery: number): number {
    if (lambda < 1e-9) return work;
    return (Math.exp(lambda * work) - 1) * (recovery + 1 / lambda);
}

/** Try every composition of the total work and price it directly. */
function bruteForce(total: number, lambda: number, recovery: number, checkpointCost: number): number {
    let best = Number.POSITIVE_INFINITY;
    const walk = (remaining: number, parts: number, cost: number): void => {
        if (remaining === 0) {
            best = Math.min(best, cost + checkpointCost * Math.max(0, parts - 1));
            return;
        }
        for (let s = 1; s <= remaining; s += 1) {
            walk(remaining - s, parts + 1, cost + expectedSegment(s, lambda, recovery));
        }
    };
    walk(total, 0, 0);
    return best;
}

describe("Optimal Checkpoint Interval", () => {
    it("matches exhaustive composition search on several settings", () => {
        const cases = [
            { work: 10, failureRate: 0.08, recovery: 2, checkpointCost: 1 },
            { work: 12, failureRate: 0.2, recovery: 1, checkpointCost: 2 },
            { work: 8, failureRate: 0.5, recovery: 3, checkpointCost: 0.5 },
        ];
        for (const settings of cases) {
            const last = frames(settings).at(-1);
            const expected = bruteForce(settings.work, settings.failureRate, settings.recovery, settings.checkpointCost);
            expect(Number(last?.meta.answer)).toBeCloseTo(expected, 9);
        }
    });

    it("needs no checkpoints when failures are impossible", () => {
        const last = frames({ work: 7, failureRate: 0, recovery: 2, checkpointCost: 1 }).at(-1);
        expect(Number(last?.meta.answer)).toBeCloseTo(7, 12);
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
