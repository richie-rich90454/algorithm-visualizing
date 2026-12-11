/**
 * reptile-meta-learning.test.ts - Meta-update identity, inner-loss descent,
 * frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./reptile-meta-learning";
import type { VisualFrame } from "@/types";

type Input = {
    tasks: Array<{ points: Array<[number, number]>; labels: number[] }>;
    innerSteps: number;
    metaIterations: number;
    innerLR: number;
    metaLR: number;
    seed: number;
};

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Reptile Meta-Learning", () => {
    it("applies theta <- theta + metaLR * meanGap at every meta update", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const metaFrames = frames.filter((frame) => frame.meta["meanGapW0"] !== undefined);
        expect(metaFrames.length).toBeGreaterThan(0);
        for (const frame of metaFrames) {
            const before = [
                Number(frame.meta["beforeW0"]),
                Number(frame.meta["beforeW1"]),
                Number(frame.meta["beforeBias"]),
            ];
            const gap = [
                Number(frame.meta["meanGapW0"]),
                Number(frame.meta["meanGapW1"]),
                Number(frame.meta["meanGapBias"]),
            ];
            const after = [
                Number(frame.meta["w0"]),
                Number(frame.meta["w1"]),
                Number(frame.meta["bias"]),
            ];
            const rate = Number(frame.meta["metaLR"]);
            for (let i = 0; i < 3; i += 1) {
                expect(after[i]).toBeCloseTo(before[i]! + rate * gap[i]!, 10);
            }
        }
    });

    it("never increases a task's inner loss", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const innerFrames = frames.filter((frame) => frame.meta["lossBefore"] !== undefined);
        expect(innerFrames.length).toBeGreaterThan(0);
        for (const frame of innerFrames) {
            expect(Number(frame.meta["lossAfter"])).toBeLessThanOrEqual(
                Number(frame.meta["lossBefore"]) + 1e-9,
            );
        }
    });

    it("is deterministic for a fixed seed", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
