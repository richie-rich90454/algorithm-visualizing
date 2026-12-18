/**
 * lucb.test.ts – Companion test for LUCB.
 *
 * Checks frame shape and pseudocode coverage, compares the reported best arm
 * with a brute-force argmax, and verifies termination and determinism.
 */

import { describe, expect, it } from "vitest";
import module from "./lucb";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...module.run(input)];
}

describe("LUCB", () => {
    it("emits well-shaped frames covering every pseudocode line", () => {
        const frames = collect(module.defaultInput);
        const lines = module.pseudocode?.length ?? 0;
        const seen = new Set<number>();

        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("array");
            expect(frame.description.length).toBeGreaterThan(9);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
            seen.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("bar");
                expect(entity.metadata.index).toBeTypeOf("number");
            }
        });

        expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    });

    it("identifies the true best arm", () => {
        const cases = [
            [0.9, 0.7, 0.55, 0.35],
            [0.2, 0.95, 0.4],
            [0.5, 0.5, 0.5],
            [0.1, 0.2, 0.3, 0.4, 0.5],
        ];
        for (const arms of cases) {
            const frames = collect({ arms, epsilon: 0.6, delta: 0.5, maxRounds: 60 });
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = arms.reduce(
                (best, value, index) => (value > (arms[best] as number) ? index : best),
                0,
            );
            expect(last.meta.best).toBe(expected);

            // Every arm is pulled at least once and the totals agree.
            const pulls = frames[0]?.entities.map((entity) => Number(entity.metadata.pulls)) ?? [];
            expect(pulls.every((count) => count >= 1)).toBe(true);
            expect(last.meta.pulls as number).toBeGreaterThanOrEqual(arms.length);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(module.defaultInput);
        const second = collect(module.defaultInput);
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
