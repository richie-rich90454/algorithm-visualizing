/**
 * stackelberg-security-game.test.ts - Brute-force allocation reference, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./stackelberg-security-game";
import type { VisualFrame } from "@/types";

type Target = { name: string; value: number; success: number };

function checkFrames(frames: VisualFrame[], targets: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(targets * 3);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent brute force over all bitmasks with the right popcount. */
function reference(targets: Target[], budget: number, mitigation: number) {
    let bestLoss = Number.POSITIVE_INFINITY;
    let bestAllocation: number[] = [];
    for (let mask = 0; mask < 1 << targets.length; mask += 1) {
        const allocation = targets.map((_t, i) => i).filter((i) => (mask >> i) & 1);
        if (allocation.length !== budget) continue;
        const coverage = targets.map((_t, i) => allocation.includes(i));
        const successes = targets.map((t, i) =>
            coverage[i] ? t.success * (1 - mitigation) : t.success,
        );
        const damages = targets.map((t, i) => successes[i]! * t.value);
        const loss = Math.max(...damages);
        if (loss < bestLoss - 1e-12) {
            bestLoss = loss;
            bestAllocation = allocation;
        }
    }
    return { bestLoss, bestAllocation };
}

describe("Stackelberg Security Game", () => {
    it("matches a brute-force allocation search", () => {
        const cases: Array<{ targets: Target[]; budget: number; mitigation: number }> = [
            {
                targets: [
                    { name: "terminal", value: 10, success: 0.5 },
                    { name: "gate", value: 8, success: 0.5 },
                    { name: "depot", value: 8, success: 0.5 },
                    { name: "bridge", value: 6, success: 0.5 },
                ],
                budget: 2,
                mitigation: 0.8,
            },
            {
                targets: [
                    { name: "a", value: 5, success: 0.9 },
                    { name: "b", value: 9, success: 0.3 },
                    { name: "c", value: 7, success: 0.6 },
                ],
                budget: 1,
                mitigation: 0.5,
            },
            {
                targets: [
                    { name: "p", value: 4, success: 0.4 },
                    { name: "q", value: 6, success: 0.7 },
                    { name: "r", value: 2, success: 0.2 },
                    { name: "s", value: 8, success: 0.5 },
                    { name: "t", value: 5, success: 0.6 },
                ],
                budget: 3,
                mitigation: 0.75,
            },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.targets.length);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(testCase.targets, testCase.budget, testCase.mitigation);
            expect(Number(final?.["bestLoss"])).toBeCloseTo(expected.bestLoss, 9);
            expect(final?.["bestAllocation"]).toEqual(expected.bestAllocation);
        }
    });

    it("never records a best loss above any evaluated allocation", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        let best = Number.POSITIVE_INFINITY;
        for (const frame of frames) {
            if (frame.meta["loss"] !== undefined) {
                const bestLoss = Number(frame.meta["bestLoss"]);
                if (Number.isFinite(bestLoss)) {
                    expect(bestLoss).toBeLessThanOrEqual(Number(frame.meta["loss"]) + 1e-12);
                }
                best = Math.min(best, Number(frame.meta["loss"]));
            }
            const damages = frame.meta["damages"] as number[] | undefined;
            if (damages && damages.length > 0) {
                const attacker = Number(frame.meta["attacker"]);
                expect(damages[attacker]).toBe(Math.max(...damages));
            }
        }
        expect(Number(frames[frames.length - 1]?.meta["bestLoss"])).toBe(best);
    });

    it("breaks ties toward the lexicographically first allocation", () => {
        const final = [...mod.run(mod.defaultInput)].pop()?.meta;
        expect(final?.["bestAllocation"]).toEqual([0, 1]);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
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
