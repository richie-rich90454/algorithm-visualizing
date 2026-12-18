/**
 * dice-coefficient.ts – Sørensen-Dice similarity over character bigrams
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Dice coefficient compares two strings by the bigrams they contain. It
 * builds a multiset of two-character chunks for each string, counts how many
 * chunks they share, and returns 2 * shared / (|A| + |B|). The value lies in
 * [0, 1]: 1 means the bigram multisets are identical, 0 means they share none.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) with a hash map of the first string's bigrams
 *   Space: O(n) for the bigram counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bigram currently read from the second string is YELLOW (comparing).
 *   - Bigrams of the first string that were already matched are GREEN.
 *   - The separator between the two bigram rows is PINK (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Split a string into overlapping bigrams.
 *
 * A one-character string yields itself; the empty string yields nothing.
 *
 * @param text The string.
 * @returns The bigram tokens in order.
 */
function bigrams(text: string): string[] {
    if (text.length === 0) return [];
    if (text.length === 1) return [text];
    const out: string[] = [];
    for (let i = 0; i + 1 < text.length; i += 1) out.push(text.slice(i, i + 2));
    return out;
}

/**
 * Build one row of bigram tokens with the two sides separated by a bar.
 *
 * @param first Bigrams of the first string.
 * @param second Bigrams of the second string.
 * @param states Token index → state.
 * @returns Character entities for the text layout.
 */
function makeTokens(
    first: string[],
    second: string[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const tokens = [...first, "|", ...second];
    return tokens.map((token, index) => ({
        id: `tok-${index}`,
        type: "character" as const,
        label: token,
        value: token,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            index,
            side: index < first.length ? "a" : index === first.length ? "separator" : "b",
        },
    }));
}

/**
 * The Dice coefficient generator.
 *
 * @param input `{ a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const a = typeof task.a === "string" ? task.a : "night";
    const b = typeof task.b === "string" ? task.b : "nacht";

    const first = bigrams(a);
    const second = bigrams(b);

    let step = 0;

    // Frame 0: the two raw strings.
    yield {
        stepNumber: step,
        entities: makeCharacters(`${a} | ${b}`, "input"),
        edges: [],
        description: `Compare "${a}" with "${b}" using their bigrams.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { a, b },
    };
    step += 1;

    // Frame 1: both bigram rows, untouched.
    yield {
        stepNumber: step,
        entities: makeTokens(first, second),
        edges: [],
        description: `Bigrams of "${a}" and "${b}": ${first.length} and ${second.length} tokens.`,
        codeLineNumber: 1,
        layout: "text",
        meta: { aTokens: first.length, bTokens: second.length },
    };
    step += 1;

    // Count the first string's bigrams, then consume matches while scanning b.
    const remaining = new Map<string, number>();
    for (const token of first) remaining.set(token, (remaining.get(token) ?? 0) + 1);

    const matchedA = new Set<number>();
    let intersection = 0;

    for (let j = 0; j < second.length; j += 1) {
        const token = second[j] ?? "";

        // Find an unconsumed copy of this bigram on the first side.
        let matchIndex = -1;
        if ((remaining.get(token) ?? 0) > 0) {
            for (let i = 0; i < first.length; i += 1) {
                if (!matchedA.has(i) && first[i] === token) {
                    matchIndex = i;
                    break;
                }
            }
        }

        const states = new Map<number, EntityState>();
        for (const i of matchedA) states.set(i, "sorted");
        states.set(first.length, "highlight");
        states.set(first.length + 1 + j, "comparing");

        if (matchIndex >= 0) {
            matchedA.add(matchIndex);
            remaining.set(token, (remaining.get(token) ?? 1) - 1);
            intersection += 1;
            states.set(matchIndex, "sorted");
        }

        yield {
            stepNumber: step,
            entities: makeTokens(first, second, states),
            edges: [],
            description:
                matchIndex >= 0
                    ? `Bigram "${token}" matched – shared count is now ${intersection}.`
                    : `Bigram "${token}" has no unused partner on the first side.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { token, intersection, matched: matchIndex >= 0 },
        };
        step += 1;
    }

    const total = first.length + second.length;
    const coefficient = total === 0 ? 1 : (2 * intersection) / total;

    // Frame: the shared count is fixed.
    yield {
        stepNumber: step,
        entities: makeTokens(first, second, new Map([...matchedA].map((i) => [i, "sorted"]))),
        edges: [],
        description: `Shared bigrams: ${intersection} of ${total}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { intersection, total },
    };
    step += 1;

    // Final frame: the coefficient.
    yield {
        stepNumber: step,
        entities: makeTokens(
            first,
            second,
            new Map([
                ...[...matchedA].map((i) => [i, "sorted"] as [number, EntityState]),
                [first.length, "highlight"] as [number, EntityState],
            ]),
        ),
        edges: [],
        description: `Dice coefficient = 2 * ${intersection} / ${total} = ${coefficient.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { intersection, total, coefficient },
    };
}

/** The Dice coefficient module, registered with the engine. */
const module: AlgorithmModule = {
    id: "dice-coefficient",
    name: "Sørensen-Dice Coefficient",
    category: "string",
    complexity: { time: "O(n * m) worst case", space: "O(n)" },
    defaultInput: { a: "night", b: "nacht" },
    visualType: "text",
    run,
    pseudocode: [
        "read the two strings",
        "build the multiset of bigrams for each string",
        "for each bigram of the second string, consume one partner from the first",
        "count the consumed partners as the intersection size",
        "return 2 * intersection / (tokens in first + tokens in second)",
    ],
    education: {
        intuition:
            "Two strings are similar if they contain many of the same two-letter chunks. The Dice coefficient measures exactly that overlap, normalized so that identical bigram multisets score 1 and disjoint ones score 0.",
        invariants: [
            "The intersection never exceeds the size of either bigram multiset.",
            "The coefficient always lies between 0 and 1 for non-empty inputs.",
            "The score is symmetric because multiset intersection is symmetric.",
        ],
        correctness:
            "Scanning the second string and consuming one unused copy of each bigram from the first computes the multiset intersection exactly. Dividing twice that count by the total number of tokens is the Sørensen-Dice definition, so the returned value equals the intended coefficient.",
        complexityRationale:
            "Counting the first string costs O(n); each bigram of the second string does one hash lookup and, while an unused partner remains, a scan of the first row, so the worst case is O(n * m) for lengths n and m. The hash map holds at most n distinct bigrams.",
        uses: [
            "Near-duplicate detection in text",
            "Name and address matching",
            "Evaluating string similarity in spell checkers",
        ],
        references: [
            "Dice, Measures of the Amount of Ecologic Association Between Species, 1945",
            "Sørensen, A method of establishing groups of equal amplitude in plant sociology, 1948",
        ],
        workedExample:
            'For "night" and "nacht" the bigrams are {ni, ig, gh, ht} and {na, ac, ch, ht}. Only "ht" is shared, so the coefficient is 2 * 1 / 8 = 0.25.',
    },
};

export default module;
