/**
 * positional-phrase-search.test.ts – Brute-force sliding-window oracle,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./positional-phrase-search";

const tokenize = (text: string): string[] =>
    text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length > 0);

/** Independent oracle: slide the phrase over each tokenized document. */
function bruteForceMatches(documents: string[], phrase: string): number[] {
    const pattern = tokenize(phrase);
    const out: number[] = [];
    documents.forEach((doc, index) => {
        const tokens = tokenize(doc);
        for (let start = 0; start + pattern.length <= tokens.length; start += 1) {
            let ok = true;
            for (let offset = 0; offset < pattern.length; offset += 1) {
                if (tokens[start + offset] !== pattern[offset]) {
                    ok = false;
                    break;
                }
            }
            if (ok) {
                out.push(index);
                break;
            }
        }
    });
    return out;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

type Frames = ReturnType<typeof collect>;

function assertFrameShape(frames: Frames): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("grid");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.edges).toEqual([]);
        expect(frame.entities).toHaveLength(5 * (3 + 1));
        frame.entities.forEach((entity) => {
            expect(entity.type).toBe("cell");
            expect(entity.metadata.row).toBeTypeOf("number");
            expect(entity.metadata.col).toBeTypeOf("number");
        });
    });
}

describe("PositionalPhraseSearch", () => {
    it("produces well-formed frames on the default input and terminates", () => {
        const frames = collect(mod.defaultInput);
        assertFrameShape(frames);
        expect(frames.length).toBeLessThan(200);
    });

    it("matches the brute-force sliding-window oracle", () => {
        const documents = [
            "the quick brown fox jumps over the lazy dog",
            "the quick brown fox",
            "quick the brown fox",
            "the brown quick fox",
            "quick fox",
        ];
        const expected = bruteForceMatches(documents, "quick brown fox");
        const final = collect(mod.defaultInput).at(-1)!;
        expect(final.meta.matches).toEqual(expected);
        expect(expected).toEqual([0, 1]);
    });

    it("agrees with the oracle on several phrases and document sets", () => {
        const cases: Array<{ documents: string[]; phrase: string }> = [
            {
                documents: ["a b c d", "d c b a", "b c a d", "a c b d"],
                phrase: "a b c",
            },
            {
                documents: ["x y z", "x z y", "y x z", "z y x"],
                phrase: "x z",
            },
            {
                documents: ["foo bar foo bar", "bar foo bar foo", "foo foo bar"],
                phrase: "foo bar foo",
            },
        ];
        for (const task of cases) {
            const expected = bruteForceMatches(task.documents, task.phrase);
            const final = collect(task).at(-1)!;
            expect(final.meta.matches).toEqual(expected);
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first.map((frame) => frame.meta.matches)).toEqual(
            second.map((frame) => frame.meta.matches),
        );
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        expect([...used].sort((a, b) => (a as number) - (b as number))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7,
        ]);
    });
});
