/**
 * kraft-mcmillan-inequality.test.ts - Sum identity and feasibility checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./kraft-mcmillan-inequality";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 2 + 1);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["family"]).toBe("kraft-mcmillan");
    });
}

function kraftSum(lengths: number[]): number {
    return lengths.reduce((sum, length) => sum + 2 ** -length, 0);
}

describe("Kraft-McMillan Inequality", () => {
    it("matches an independent sum on a complete code", () => {
        const lengths = [1, 2, 3, 3];
        const frames = [...mod.run({ lengths })];
        checkFrames(frames, lengths.length);
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["running"])).toBeCloseTo(kraftSum(lengths), 6);
        expect(meta?.["feasible"]).toBe(true);
        expect(meta?.["complete"]).toBe(true);
    });

    it("rejects lengths whose sum exceeds one", () => {
        const lengths = [1, 1, 1];
        const frames = [...mod.run({ lengths })];
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["running"])).toBeCloseTo(1.5, 6);
        expect(meta?.["feasible"]).toBe(false);
    });

    it("agrees with the inequality on random length sets", () => {
        for (const lengths of [[2], [2, 2], [2, 2, 2], [1, 3, 3, 3, 3], [4, 4, 4, 4, 4, 4]]) {
            const frames = [...mod.run({ lengths })];
            const meta = frames[frames.length - 1]?.meta;
            const expected = kraftSum(lengths);
            expect(Number(meta?.["running"])).toBeCloseTo(expected, 6);
            expect(meta?.["feasible"]).toBe(expected <= 1 + 1e-9);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
