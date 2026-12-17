/**
 * thompson-nfa-construction.test.ts – NFA simulation against a RegExp oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./thompson-nfa-construction";
import type { VisualFrame } from "@/types";

/** The edges of the final frame, labelled "from-ch→to". */
function finalNfa(regex: string): {
    delta: Map<number, Array<{ label: string; to: number }>>;
    start: number;
    accept: number;
} {
    const frames = [...mod.run({ regex })];
    const last = frames[frames.length - 1] as VisualFrame;
    const delta = new Map<number, Array<{ label: string; to: number }>>();
    for (const entity of last.entities) {
        const parsed = /^(\d+)-(.+)→(\d+)$/.exec(String(entity.label));
        if (!parsed) continue;
        const from = Number(parsed[1]);
        const list = delta.get(from) ?? [];
        list.push({ label: parsed[2]!, to: Number(parsed[3]) });
        delta.set(from, list);
    }
    return { delta, start: Number(last.meta["start"]), accept: Number(last.meta["accept"]) };
}

function simulate(regex: string, word: string): boolean {
    const { delta, start, accept } = finalNfa(regex);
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
    let states = closure(new Set([start]));
    for (const char of word) {
        const next = new Set<number>();
        for (const state of states) {
            for (const edge of delta.get(state) ?? []) if (edge.label === char) next.add(edge.to);
        }
        states = closure(next);
    }
    return states.has(accept);
}

/** All words over the alphabet up to a given length. */
function words(alphabet: string[], maxLength: number): string[] {
    const out = [""];
    for (let length = 1; length <= maxLength; length += 1) {
        for (const word of out.filter((w) => w.length === length - 1)) {
            for (const letter of alphabet) out.push(word + letter);
        }
    }
    return out;
}

describe("Thompson NFA", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    for (const regex of ["a(b|c)", "a*b(c|d)?", "(ab|c)+"]) {
        it(`accepts exactly the language of /${regex}/ (independent oracle)`, () => {
            for (const word of words(["a", "b", "c", "d"], 4)) {
                expect(simulate(regex, word)).toBe(new RegExp(`^(?:${regex})$`).test(word));
            }
        });
    }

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
