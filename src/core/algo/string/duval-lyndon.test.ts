/**
 * duval-lyndon.test.ts – Lyndon factorization oracle plus frame shape.
 */

import { describe, expect, it } from "vitest";
import duvalLyndon from "./duval-lyndon";

describe("DuvalLyndon", () => {
    it("yields at least one frame", () => {
        const generator = duvalLyndon.run(duvalLyndon.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = duvalLyndon.run(duvalLyndon.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("splits the text into non-increasing Lyndon words", () => {
        for (const text of ["banana", "aaaa", "abab", "mississippi", "b", ""]) {
            const frames = [...duvalLyndon.run({ text })];
            const ranges = frames[frames.length - 1]!.meta["matches"] as string[];
            const factors = ranges.map((range) => {
                const [start, end] = range.split("-").map(Number) as [number, number];
                return text.slice(start, end + 1);
            });
            expect(factors.join(""), JSON.stringify(text)).toBe(text);
            for (const factor of factors) {
                for (let r = 1; r < factor.length; r += 1) {
                    expect(factor < factor.slice(r) + factor.slice(0, r), factor).toBe(true);
                }
            }
            for (let q = 1; q < factors.length; q += 1) {
                expect((factors[q - 1] as string) >= (factors[q] as string)).toBe(true);
            }
        }
    });
});
