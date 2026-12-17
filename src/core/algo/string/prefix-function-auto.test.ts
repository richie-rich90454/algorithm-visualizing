/**
 * prefix-function-auto.test.ts – Minimum viable test for the automaton.
 */

import { describe, expect, it } from "vitest";
import prefixFunctionAuto from "./prefix-function-auto";

describe("PrefixFunctionAuto", () => {
    it("yields at least one frame", () => {
        const generator = prefixFunctionAuto.run(prefixFunctionAuto.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = prefixFunctionAuto.run(prefixFunctionAuto.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });

    it("reports the number of occurrences that a naive search finds", () => {
        const cases: Array<[string, string]> = [
            ["ababcabababcab", "ababcab"],
            ["aaaa", "aa"],
            ["abc", "z"],
            ["", "a"],
            ["abc", ""],
            ["abababab", "abab"],
        ];
        for (const [text, pattern] of cases) {
            const frames = [...prefixFunctionAuto.run({ text, pattern })];
            const last = frames[frames.length - 1]!;
            let expected = 0;
            for (let i = 0; pattern.length > 0 && i + pattern.length <= text.length; i += 1) {
                if (text.slice(i, i + pattern.length) === pattern) expected += 1;
            }
            expect(last.meta["matches"], `${text} / ${pattern}`).toBe(expected);
        }
    });
});
