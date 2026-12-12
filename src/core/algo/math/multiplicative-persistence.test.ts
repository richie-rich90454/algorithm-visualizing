/**
 * multiplicative-persistence.test.ts – Oracle and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import persistence from "./multiplicative-persistence";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent digit-product loop. */
function oracle(n: number): { persistence: number; finalDigit: number } {
    let value = n;
    let steps = 0;
    while (value >= 10) {
        let product = 1;
        for (const digit of String(value)) {
            product *= Number(digit);
        }
        value = product;
        steps += 1;
    }
    return { persistence: steps, finalDigit: value };
}

describe("MultiplicativePersistence", () => {
    it("matches the oracle on several inputs", () => {
        for (const n of [0, 7, 39, 77, 277777788888899]) {
            const frames = collect(persistence.run({ n }));
            const last = frames[frames.length - 1];
            const expected = oracle(n);
            expect(last?.meta["persistence"]).toBe(expected.persistence);
            expect(last?.meta["finalDigit"]).toBe(expected.finalDigit);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(persistence.run(persistence.defaultInput));
        const lineCount = persistence.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("array");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(persistence.run(persistence.defaultInput));
        const second = collect(persistence.run(persistence.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
