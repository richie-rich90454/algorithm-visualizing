/**
 * successive-rejects.test.ts – Brute-force best arm, elimination order,
 * budget accounting, frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./successive-rejects";

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        expect(frame.entities).toHaveLength(8);
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("bar");
            expect(Number.isFinite(entity.value as number)).toBe(true);
        });
    });
}

describe("SuccessiveRejects", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.length).toBeLessThan(100);
    });

    it("reports the arm with the largest mean, matching brute force", () => {
        const arms = [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68];
        let expected = 0;
        for (let i = 1; i < arms.length; i += 1) {
            if ((arms[i] as number) > (arms[expected] as number)) expected = i;
        }
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        expect(final.meta.best).toBe(expected);
        expect(final.entities[expected]?.state).toBe("sorted");
    });

    it("eliminates arms in increasing mean order", () => {
        const arms = [0.62, 0.81, 0.43, 0.74, 0.55, 0.91, 0.37, 0.68];
        const expectedOrder = arms
            .map((value, index) => ({ value, index }))
            .sort((a, b) => (a.value !== b.value ? a.value - b.value : b.index - a.index))
            .map((entry) => entry.index)
            .slice(0, arms.length - 1);
        const eliminatedOrder = collect(mod.defaultInput)
            .filter((frame) => typeof frame.meta.worst === "number")
            .map((frame) => frame.meta.worst as number);
        expect(eliminatedOrder).toEqual(expectedOrder);
    });

    it("never exceeds the pull budget and accounts for every pull", () => {
        const budget = 60;
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        const pulls = final.meta.pulls as number[];
        expect(pulls.reduce((a, b) => a + b, 0)).toBe(final.meta.budgetUsed);
        expect(final.meta.budgetUsed as number).toBeLessThanOrEqual(budget);
        expect(final.meta.budgetUsed as number).toBeGreaterThan(0);
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.pulls)).toEqual(
            second.map((frame) => frame.meta.pulls),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });
});
