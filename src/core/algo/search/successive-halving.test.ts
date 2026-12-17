/**
 * successive-halving.test.ts – Property tests for Successive Halving.
 *
 * Compares the module's winner against an independent reference that applies
 * the same halving rule directly to the arm means.
 */

import { describe, expect, it } from "vitest";
import successiveHalving from "./successive-halving";

function drain(input: unknown) {
    return [...successiveHalving.run(input)];
}

function lastMeta(frames: ReturnType<typeof drain>) {
    const last = frames[frames.length - 1];
    return last?.meta ?? {};
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

/** Independent reference: keep the top half by mean, ties to the lower index. */
function referenceWinner(arms: number[]): number {
    let survivors = arms.map((_, index) => index);
    while (survivors.length > 1) {
        const ranked = [...survivors].sort((a, b) => {
            const diff = (arms[b] ?? 0) - (arms[a] ?? 0);
            return diff !== 0 ? diff : a - b;
        });
        survivors = ranked.slice(0, Math.ceil(survivors.length / 2)).sort((a, b) => a - b);
    }
    return survivors[0] ?? -1;
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

describe("SuccessiveHalving", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(successiveHalving.defaultInput);
        const pseudo = successiveHalving.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("array");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(500);
    });

    it("is deterministic", () => {
        const first = drain(successiveHalving.defaultInput);
        const second = drain(successiveHalving.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("matches the reference and never eliminates the best arm", () => {
        const random = mulberry32(0xba11);
        const cases: number[][] = [[1], [2, 1], [1, 2, 3, 4], [0.5, 0.5, 0.5, 0.5], [3, 3, 1, 3]];
        for (let t = 0; t < 25; t += 1) {
            const count = 1 + Math.floor(random() * 12);
            cases.push(
                Array.from({ length: count }, () => Math.round((random() * 20 - 10) * 100) / 100),
            );
        }

        for (const arms of cases) {
            const budget = 1 + Math.floor(random() * 40);
            const meta = lastMeta(drain({ arms, budget }));
            const expected = referenceWinner(arms);
            expect(meta.best).toBe(expected);

            const bestValue = Math.max(...arms);
            if (expected >= 0) {
                expect(arms[expected]).toBe(bestValue);
            }
        }
    });
});
