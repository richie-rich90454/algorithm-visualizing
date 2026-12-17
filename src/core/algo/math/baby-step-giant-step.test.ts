/**
 * baby-step-giant-step.test.ts – Minimum viable test for BSGS.
 */

import { describe, expect, it } from "vitest";
import babyStepGiantStep from "./baby-step-giant-step";

describe("BabyStepGiantStep", () => {
    it("yields at least one frame", () => {
        const generator = babyStepGiantStep.run(babyStepGiantStep.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = babyStepGiantStep.run(babyStepGiantStep.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("recovers an exponent that actually satisfies a^x = b (mod p)", () => {
        for (const [a, b, p] of [
            [2, 5, 29],
            [3, 7, 31],
            [2, 1, 17],
            [5, 4, 23],
        ] as Array<[number, number, number]>) {
            const frames = [...babyStepGiantStep.run({ a, b, p })];
            const x = frames[frames.length - 1]?.meta["solution"] as number;
            expect(x).toBeGreaterThanOrEqual(0);
            let residue = 1;
            for (let i = 0; i < x; i += 1) residue = (residue * a) % p;
            expect(residue).toBe(((b % p) + p) % p);
        }
    });
});
