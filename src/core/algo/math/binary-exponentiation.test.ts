/**
 * binary-exponentiation.test.ts – Minimum viable test for Binary Exponentiation.
 */

import { describe, expect, it } from "vitest";
import binaryExponentiation from "./binary-exponentiation";

describe("BinaryExponentiation", () => {
    it("yields at least one frame", () => {
        const generator = binaryExponentiation.run(binaryExponentiation.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = binaryExponentiation.run(binaryExponentiation.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("matches repeated multiplication", () => {
        for (const [base, exponent] of [
            [3, 13],
            [2, 0],
            [5, 7],
            [-2, 5],
            [10, 10],
        ] as Array<[number, number]>) {
            const frames = [...binaryExponentiation.run({ base, exponent })];
            let expected = 1;
            for (let i = 0; i < exponent; i += 1) expected *= base;
            expect(frames[frames.length - 1]?.meta["result"]).toBe(expected);
        }
    });
});
