/** Brute-force edit-distance oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./symspell-correction";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function levenshtein(a: string, b: string): number {
    const table = Array.from({ length: a.length + 1 }, () =>
        new Array<number>(b.length + 1).fill(0),
    );
    for (let i = 0; i <= a.length; i += 1) (table[i] as number[])[0] = i;
    for (let j = 0; j <= b.length; j += 1) (table[0] as number[])[j] = j;
    for (let i = 1; i <= a.length; i += 1) {
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            (table[i] as number[])[j] = Math.min(
                ((table[i - 1] as number[])[j] ?? 0) + 1,
                ((table[i] as number[])[j - 1] ?? 0) + 1,
                ((table[i - 1] as number[])[j - 1] ?? 0) + cost,
            );
        }
    }
    return (table[a.length] as number[])[b.length] ?? 0;
}

function referenceBest(
    query: string,
    dictionary: string[],
    frequencies: Record<string, number>,
    maxDistance: number,
): { best: string | null; distance: number | null } {
    let best: string | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    let bestFrequency = -1;
    for (const word of dictionary) {
        const distance = levenshtein(query, word);
        if (distance > maxDistance) continue;
        const frequency = frequencies[word] ?? 1;
        const improves =
            best === null ||
            distance < bestDistance ||
            (distance === bestDistance && frequency > bestFrequency) ||
            (distance === bestDistance && frequency === bestFrequency && word < best);
        if (improves) {
            best = word;
            bestDistance = distance;
            bestFrequency = frequency;
        }
    }
    return { best, distance: best === null ? null : bestDistance };
}

function result(input: unknown): { best: string | null; distance: number | null } {
    const list = frames(input);
    const last = list[list.length - 1];
    return {
        best: (last?.meta["best"] as string | null) ?? null,
        distance: (last?.meta["bestDistance"] as number | null) ?? null,
    };
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("SymSpell Correction", () => {
    it("corrects the default query to the highest-frequency nearest word", () => {
        expect(result(mod.defaultInput)).toEqual({ best: "hello", distance: 1 });
    });

    it("returns the exact word when it is in the dictionary", () => {
        expect(result({ word: "hero", dictionary: ["hello", "hero"], maxDistance: 2 }).best).toBe(
            "hero",
        );
    });

    it("rejects candidates whose true distance exceeds the budget", () => {
        // "ab" and "ba" share the deletion variants "a" and "b" but are two edits apart.
        expect(result({ word: "ab", dictionary: ["ba"], maxDistance: 1 })).toEqual({
            best: null,
            distance: null,
        });
    });

    it("returns nothing when the budget excludes every word", () => {
        expect(result({ word: "zzz", dictionary: ["hello", "help"], maxDistance: 0 })).toEqual({
            best: null,
            distance: null,
        });
    });

    it("agrees with brute force over the whole dictionary", () => {
        const letters = ["a", "b", "c", "d"];
        let seed = 20240501;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        const makeWord = (): string => {
            const length = 1 + (next() % 4);
            let word = "";
            for (let i = 0; i < length; i += 1) word += letters[next() % letters.length];
            return word;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const dictionary = Array.from({ length: 1 + (next() % 5) }, makeWord);
            const frequencies: Record<string, number> = {};
            dictionary.forEach((word) => {
                frequencies[word] = 1 + (next() % 9);
            });
            const query = makeWord();
            const maxDistance = next() % 3;
            const expected = referenceBest(query, dictionary, frequencies, maxDistance);
            expect(result({ word: query, dictionary, frequencies, maxDistance })).toEqual(expected);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
