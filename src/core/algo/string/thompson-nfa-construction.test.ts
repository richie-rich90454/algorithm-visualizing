/**
 * thompson-nfa-construction.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./thompson-nfa-construction";

describe("Thompson NFA", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("final NFA accepts exactly the default regex language (independent oracle)", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1]!;
        const delta = new Map<number, Array<{ label: string; to: number }>>();
        for (const entity of last.entities) {
            const parsed = /^(\d+)-(.+)→(\d+)$/.exec(String(entity.label));
            if (!parsed) continue;
            const from = Number(parsed[1]);
            const list = delta.get(from) ?? [];
            list.push({ label: parsed[2]!, to: Number(parsed[3]) });
            delta.set(from, list);
        }
        const closure = (states: Set<number>): Set<number> => {
            const out = new Set(states);
            const stack = [...states];
            while (stack.length > 0) {
                const state = stack.pop()!;
                for (const edge of delta.get(state) ?? []) {
                    if (edge.label === "ε" && !out.has(edge.to)) {
                        out.add(edge.to);
                        stack.push(edge.to);
                    }
                }
            }
            return out;
        };
        const accepts = (word: string): boolean => {
            let states = closure(new Set([0]));
            for (const char of word) {
                const next = new Set<number>();
                for (const state of states) {
                    for (const edge of delta.get(state) ?? [])
                        if (edge.label === char) next.add(edge.to);
                }
                states = closure(next);
            }
            return states.has(7);
        };
        const words = [""];
        for (let length = 1; length <= 3; length += 1) {
            for (const word of words.filter((w) => w.length === length - 1)) {
                for (const letter of ["a", "b", "c"]) words.push(word + letter);
            }
        }
        for (const word of words) expect(accepts(word)).toBe(/^a(b|c)$/.test(word));
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });
});
