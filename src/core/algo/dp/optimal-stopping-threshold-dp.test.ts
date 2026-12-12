/**
 * optimal-stopping-threshold-dp.test.ts – Exhaustive policy and sequence
 * enumeration, threshold monotonicity, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./optimal-stopping-threshold-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function answerFor(offers: number, periods: number): number {
    const frames = collect({ offers, periods });
    return Number(frames[frames.length - 1]!.meta["answer"]);
}

/** Average reward of a policy that accepts (t, x) when accept[t][x] is true. */
function evaluatePolicy(
    offers: number,
    periods: number,
    accept: (t: number, x: number) => boolean,
): number {
    const sequences = offers ** periods;
    let total = 0;
    for (let code = 0; code < sequences; code += 1) {
        let rest = code;
        let reward = 0;
        for (let t = 1; t <= periods; t += 1) {
            const x = (rest % offers) + 1;
            rest = Math.floor(rest / offers);
            if (accept(t, x)) {
                reward = x;
                break;
            }
            if (t === periods) {
                reward = 0;
            }
        }
        total += reward;
    }
    return total / sequences;
}

/** Enumerate every accept/reject policy and keep the best average reward. */
function brute(offers: number, periods: number): number {
    const bits = offers * periods;
    let best = 0;
    for (let policy = 0; policy < 1 << bits; policy += 1) {
        const accept = (t: number, x: number): boolean =>
            ((policy >> ((t - 1) * offers + (x - 1))) & 1) === 1;
        best = Math.max(best, evaluatePolicy(offers, periods, accept));
    }
    return best;
}

describe("OptimalStoppingThreshold", () => {
    it("matches exhaustive policy enumeration", () => {
        const cases: Array<[number, number]> = [
            [4, 3],
            [5, 2],
            [3, 4],
        ];
        for (const [offers, periods] of cases) {
            expect(answerFor(offers, periods)).toBeCloseTo(brute(offers, periods), 9);
        }
    });

    it("the reported threshold policy is itself optimal", () => {
        const offers = 5;
        const periods = 3;
        const frames = collect({ offers, periods });
        const thresholds = new Array<number>(periods + 1).fill(1);
        const seen: number[] = [];
        for (const frame of frames) {
            if (frame.codeLineNumber === 7 && typeof frame.meta["threshold"] === "number") {
                seen.push(Number(frame.meta["threshold"]));
            }
        }
        // Frames arrive from the last period to the first.
        for (let t = periods; t >= 1; t -= 1) {
            thresholds[t] = seen[periods - t] ?? 1;
        }
        const value = evaluatePolicy(offers, periods, (t, x) => x >= (thresholds[t] ?? 1));
        expect(value).toBeCloseTo(answerFor(offers, periods), 9);
    });

    it("thresholds do not increase toward the deadline", () => {
        const offers = 6;
        const periods = 5;
        const frames = collect({ offers, periods });
        const seen: number[] = [];
        for (const frame of frames) {
            if (frame.codeLineNumber === 7 && typeof frame.meta["threshold"] === "number") {
                seen.push(Number(frame.meta["threshold"]));
            }
        }
        // seen[0] is period T, seen[T-1] is period 1.
        for (let index = 0; index + 1 < seen.length; index += 1) {
            expect(seen[index]!).toBeLessThanOrEqual(seen[index + 1]!);
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates with a numeric answer", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
