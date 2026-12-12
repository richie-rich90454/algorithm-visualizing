/**
 * lesk-word-sense-disambiguation.test.ts - Independent set-intersection
 * oracle, maximality and tie-breaking, contrastive contexts, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lesk-word-sense-disambiguation";
import type { VisualFrame } from "@/types";

interface Sense {
    id: string;
    gloss: string;
}
interface Entry {
    word: string;
    gloss: string;
}
interface Input {
    sentence: string[];
    target: string;
    senses: Sense[];
    dictionary: Entry[];
}

const words = (text: string): string[] => text.toLowerCase().match(/[a-z0-9']+/g) ?? [];

/** Independent oracle: build a set, intersect with a set, scan for the maximum. */
function oracle({ sentence, senses, dictionary }: Input): { scores: number[]; chosen: number } {
    const context = new Set<string>();
    for (const word of sentence) {
        context.add(word.toLowerCase());
        for (const entry of dictionary) {
            if (entry.word.toLowerCase() === word.toLowerCase()) {
                for (const token of words(entry.gloss)) context.add(token);
            }
        }
    }
    const scores = senses.map((sense) => {
        const gloss = new Set(words(sense.gloss));
        let shared = 0;
        for (const token of gloss) if (context.has(token)) shared += 1;
        return shared;
    });
    let chosen = 0;
    for (let i = 1; i < scores.length; i += 1) if (scores[i]! > scores[chosen]!) chosen = i;
    return { scores, chosen };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Lesk word sense disambiguation", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent overlap scores and choice", () => {
        const frames = collect(input);
        const last = frames.at(-1)!;
        const expected = oracle(input);
        expect(last.meta["scores"]).toEqual(expected.scores);
        expect(last.meta["chosen"]).toBe(input.senses[expected.chosen]!.id);
        expect(Number(last.meta["chosenIndex"])).toBe(expected.chosen);
    });

    it("picks the river sense in a river context", () => {
        const river: Input = {
            sentence: ["we", "sat", "by", "the", "river", "bank"],
            target: "bank",
            senses: [
                { id: "bank:1", gloss: "an institution that keeps money in an account" },
                { id: "bank:2", gloss: "the sloping land beside a river" },
            ],
            dictionary: [{ word: "river", gloss: "a stream of water on the land" }],
        };
        const expected = oracle(river);
        expect(expected.chosen).toBe(1);
        expect(collect(river).at(-1)!.meta["chosen"]).toBe("bank:2");
    });

    it("breaks ties toward the first sense", () => {
        const tied: Input = {
            sentence: ["the", "bank"],
            target: "bank",
            senses: [
                { id: "a", gloss: "the same gloss" },
                { id: "b", gloss: "the same gloss" },
            ],
            dictionary: [],
        };
        expect(oracle(tied).chosen).toBe(0);
        expect(collect(tied).at(-1)!.meta["chosen"]).toBe("a");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.senses.length);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
