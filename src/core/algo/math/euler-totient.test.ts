/**
 * euler-totient.test.ts – Minimum viable test for Euler's Totient.
 */

import { describe, expect, it } from "vitest";
import eulerTotient from "./euler-totient";

describe("EulerTotient", () => {
    it("yields at least one frame", () => {
        const generator = eulerTotient.run(eulerTotient.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = eulerTotient.run(eulerTotient.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("reports phi(n) equal to a direct coprime count", () => {
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        for (const n of [1, 10, 12, 30]) {
            const frames = [...eulerTotient.run({ n })];
            const phi = Number(frames[frames.length - 1]?.meta["phi"]);
            let expected = 0;
            for (let k = 1; k <= n; k += 1) if (gcd(k, n) === 1) expected += 1;
            expect(phi).toBe(expected);
        }
        expect(Number([...eulerTotient.run({ n: 12 })].at(-1)?.meta["phi"])).toBe(4);
    });
});
