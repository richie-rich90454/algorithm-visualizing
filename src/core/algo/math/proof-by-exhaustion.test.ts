/** proof-by-exhaustion.test.ts - Independent primality oracle, the n = 40 trap, frame shape. */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./proof-by-exhaustion";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Independent primality check by trial division. */
function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) return false;
    return true;
}

describe("Proof by Exhaustion", () => {
    it("declares a proof after the default bound without having checked n = 40", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["counterexample"]).toBe(-1);
        expect(meta?.["claimedProof"]).toBe(true);
        expect(isPrime(39 * 39 + 39 + 41)).toBe(true);
    });

    it("finds the counterexample as soon as the bound reaches it", () => {
        const frames = [...mod.run({ bound: 40 })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["counterexample"]).toBe(40);
        expect(meta?.["claimedProof"]).toBe(false);
        const failing = frames[frames.length - 1]?.entities.find(
            (entity) => entity.metadata["n"] === 40,
        );
        expect(failing?.value).toBe(1681);
        expect(failing?.metadata["divisor"]).toBe(41);
        expect(isPrime(1681)).toBe(false);
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame));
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
