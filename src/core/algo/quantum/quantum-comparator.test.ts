/**
 * quantum-comparator.test.ts - Numeric oracle, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./quantum-comparator";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], bits: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(bits * 2 + 3);
        expect(frame.meta["rows"]).toBe(3);
        expect(Number(frame.meta["cols"])).toBeGreaterThanOrEqual(Math.max(bits, 3));
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Quantum comparator", () => {
    it("agrees with numeric comparison on every pair of three-bit registers", () => {
        for (let a = 0; a < 8; a += 1) {
            for (let b = 0; b < 8; b += 1) {
                const frames = [...mod.run({ a, b, bits: 3 })];
                checkFrames(frames, 3);
                const meta = frames[frames.length - 1]?.meta;
                const less = Number(meta?.["less"]);
                const equal = Number(meta?.["equal"]);
                const greater = Number(meta?.["greater"]);
                expect(less).toBe(a < b ? 1 : 0);
                expect(equal).toBe(a === b ? 1 : 0);
                expect(greater).toBe(a > b ? 1 : 0);
                expect(less + equal + greater).toBe(1);
            }
        }
    });

    it("keeps the flags monotone as the scan proceeds", () => {
        const frames = [...mod.run({ a: 2, b: 6, bits: 3 })];
        checkFrames(frames, 3);
        let previousLess = 0;
        let previousGreater = 0;
        let previousEqual = 1;
        for (const frame of frames.slice(2)) {
            const less = Number(frame.meta["less"]);
            const equal = Number(frame.meta["equal"]);
            const greater = Number(frame.meta["greater"]);
            expect(less).toBeGreaterThanOrEqual(previousLess);
            expect(greater).toBeGreaterThanOrEqual(previousGreater);
            expect(equal).toBeLessThanOrEqual(previousEqual);
            previousLess = less;
            previousGreater = greater;
            previousEqual = equal;
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
