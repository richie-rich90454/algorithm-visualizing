/**
 * talmud-bankruptcy.test.ts – Oracle, shape, termination and determinism.
 */

import { describe, expect, it } from "vitest";
import talmudBankruptcy from "./talmud-bankruptcy";

/** Independent oracle: constrained equal awards by binary search on the level. */
const cea = (amount: number, caps: number[]): number[] => {
    let low = 0;
    let high = Math.max(0, ...caps);
    for (let iteration = 0; iteration < 200; iteration += 1) {
        const mid = (low + high) / 2;
        const total = caps.reduce((sum, cap) => sum + Math.min(cap, mid), 0);
        if (total < amount) {
            low = mid;
        } else {
            high = mid;
        }
    }
    const level = (low + high) / 2;
    return caps.map((cap) => Math.min(cap, level));
};

const collect = () => [...talmudBankruptcy.run(talmudBankruptcy.defaultInput)];

describe("TalmudBankruptcy", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(2);
        const lineCount = talmudBankruptcy.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(frame.entities.length).toBe(6 * 3);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.layout).toBe("grid");
        });
    });

    it("matches the constrained-equal-awards oracle", () => {
        const estate = 400;
        const claims = [100, 200, 300];
        const halves = claims.map((claim) => claim / 2);
        const firstBudget = Math.min(estate, claims.reduce((a, b) => a + b, 0) / 2);
        const first = cea(firstBudget, halves);
        const second = cea(estate - firstBudget, halves);
        const expected = first.map((value, index) => value + (second[index] ?? 0));

        const frames = collect();
        const payout = frames[frames.length - 1]?.meta.payout as number[];
        payout.forEach((value, index) => {
            expect(value).toBeCloseTo(expected[index] ?? 0, 6);
            expect(value).toBeLessThanOrEqual(claims[index] ?? 0);
        });
        expect(payout.reduce((a, b) => a + b, 0)).toBeCloseTo(estate, 6);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        const lines = new Set((talmudBankruptcy.pseudocode ?? []).map((_, index) => index));
        expect(used).toEqual(lines);
    });

    it("terminates and is deterministic across runs", () => {
        const signature = (frames: ReturnType<typeof collect>): string =>
            frames
                .map(
                    (frame) =>
                        `${frame.description}|${frame.codeLineNumber}|` +
                        frame.entities.map((e) => `${e.id}:${e.label}:${e.state}`).join(","),
                )
                .join("\n");
        expect(signature(collect())).toBe(signature(collect()));
    });
});
