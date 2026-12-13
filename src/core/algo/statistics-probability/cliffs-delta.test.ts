/**
 * cliffs-delta.test.ts - Independent dominance count, Mann-Whitney identity,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cliffs-delta";
import type { VisualFrame } from "@/types";

interface Input {
    a: number[];
    b: number[];
}

function checkFrames(frames: VisualFrame[], n: number, m: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(n * m);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("CliffsDelta", () => {
    it("matches a brute-force dominance count and the Mann-Whitney identity", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.a.length, input.b.length);

        let wins = 0;
        let losses = 0;
        for (const x of input.a) {
            for (const y of input.b) {
                if (x > y) wins += 1;
                else if (x < y) losses += 1;
            }
        }
        const pairs = input.a.length * input.b.length;
        const expectedDelta = (wins - losses) / pairs;
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["dominance"])).toBe(wins - losses);
        expect(Number(final?.["delta"])).toBeCloseTo(expectedDelta, 12);

        const u = wins + 0.5 * (pairs - wins - losses);
        expect(Number(final?.["delta"])).toBeCloseTo((2 * u) / pairs - 1, 12);
    });

    it("stays within the closed interval from minus one to one", () => {
        for (const input of [
            { a: [10, 11], b: [1, 2] },
            { a: [1, 2], b: [10, 11] },
            { a: [1, 2], b: [1, 2] },
        ]) {
            const frames = [...mod.run(input)];
            const delta = Number(frames[frames.length - 1]?.meta["delta"]);
            expect(delta).toBeGreaterThanOrEqual(-1);
            expect(delta).toBeLessThanOrEqual(1);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
