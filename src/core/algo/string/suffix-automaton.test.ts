/**
 * suffix-automaton.test.ts – Minimum viable test for the Suffix Automaton.
 */

import { describe, expect, it } from "vitest";
import suffixAutomaton from "./suffix-automaton";

describe("SuffixAutomaton", () => {
    it("yields at least one frame", () => {
        const generator = suffixAutomaton.run(suffixAutomaton.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("accepts every substring and rejects a non-substring (independent oracle)", () => {
        const text = "ababa";
        const list = [...suffixAutomaton.run({ text })];
        const last = list[list.length - 1]!;
        const delta = new Map<string, string>();
        for (const edge of last.edges) delta.set(`${edge.sourceId}|${edge.label}`, edge.targetId);
        const accepts = (word: string): boolean => {
            let state = "state-0";
            for (const char of word) {
                const next = delta.get(`${state}|${char}`);
                if (!next) return false;
                state = next;
            }
            return true;
        };
        for (let i = 0; i < text.length; i += 1) {
            for (let j = i + 1; j <= text.length; j += 1) {
                expect(accepts(text.slice(i, j))).toBe(true);
            }
        }
        expect(accepts("bb")).toBe(false);
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = suffixAutomaton.run(suffixAutomaton.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
