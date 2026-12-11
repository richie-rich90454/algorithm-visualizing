/**
 * lempel-ziv-complexity.ts - LZ76 Complexity Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The LZ76 measure parses a string from left to right into phrases, where each
 * phrase is the shortest substring starting at the pointer that did not occur
 * in the text seen so far (the phrase may reuse its own prefix plus one new
 * symbol). The number of phrases c(n) estimates the string's algorithmic
 * complexity: highly repetitive strings parse into few phrases, random ones
 * into many. Normalizing by n / log2(n) makes values comparable across lengths.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with naive substring search
 *   Space: O(n) for the string and phrase list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The string is drawn as a row of characters.
 *   - Parsed characters are settled, the current phrase is highlighted, and
 *     the unparsed suffix stays idle.
 *   - The final frame reports the phrase count and its normalized value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    text?: string;
}

function makeChars(text: string, start: number, end: number): VisualEntity[] {
    return [...text].map((ch, index) => {
        let state: EntityState = "idle";
        if (index < start) state = "sorted";
        else if (index >= start && index < end) state = "comparing";
        return {
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "1011010101").slice(0, 24);
    const n = text.length;
    const phrases: string[] = [];
    let pointer = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        start: number,
        end: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeChars(text, start, end),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            family: "lempel-ziv-complexity",
            length: n,
            pointer,
            complexity: phrases.length,
            normalized: n > 0 ? Number(((phrases.length * Math.log2(Math.max(2, n))) / n).toFixed(6)) : 0,
            phrases: phrases.slice(),
            ...extra,
        },
    });

    yield frame(`Input string of length ${n}: ${text}`, 0, 0, 0);
    yield frame("Set pointer i = 0 and phrase count c = 0.", 1, 0, 0);

    while (pointer < n) {
        let k = 1;
        while (pointer + k <= n && text.slice(0, pointer + k - 1).includes(text.slice(pointer, pointer + k))) {
            k += 1;
        }
        const length = Math.min(k, n - pointer);
        const phrase = text.slice(pointer, pointer + length);

        yield frame(
            `At i = ${pointer}: shortest unseen candidate is "${phrase}" (length ${length}).`,
            2,
            pointer,
            pointer + length,
            { candidate: phrase },
        );

        phrases.push(phrase);
        const start = pointer;
        pointer += length;
        yield frame(`Emit phrase "${phrase}" and advance i to ${pointer}.`, 3, start, pointer);

        yield frame(`Phrase count c is now ${phrases.length}.`, 4, start, pointer);
    }

    yield frame(`Pointer reached the end at i = ${pointer}; parsing complete.`, 5, n, n);
    const normalized = n > 0 ? Number(((phrases.length * Math.log2(Math.max(2, n))) / n).toFixed(6)) : 0;
    yield frame(
        `Done: LZ76 complexity is ${phrases.length} phrases; normalized value ${normalized}.`,
        6,
        n,
        n,
        { normalized },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A string that repeats itself can be described by copying earlier pieces plus occasional new symbols, so the number of phrases in the greedy parse is a proxy for how much genuinely new information each position adds. Random strings rarely match their past and produce roughly one phrase per few symbols, while periodic strings collapse into a handful of long phrases.",
        invariants: [
            "The concatenation of all phrases reconstructs the input string.",
            "Each phrase is new with respect to the text before its last character.",
            "The pointer advances by the phrase length and never moves backward.",
        ],
        correctness:
            "At each step the loop extends the candidate until it no longer appears in the preceding text, so the emitted phrase is exactly the shortest one that could not have been copied wholesale. Dropping its last symbol always leaves a substring that did occur earlier, which is why a phrase can be encoded as a reference plus one literal. The parse covers the string exactly, so the phrase count is well defined.",
        complexityRationale:
            "Each phrase performs substring searches over prefixes of length at most n, and there are at most n phrases, so the naive bound is O(n^2) time. The string and the phrase list take O(n) space.",
        uses: [
            "Estimating Kolmogorov complexity of sequences in empirical work",
            "Detecting randomness or structure in time series and DNA",
            "Measuring complexity in EEG and physiological signals",
        ],
        references: [
            "Lempel and Ziv, On the complexity of finite sequences, IEEE Transactions on Information Theory, 1976",
            "Cover and Thomas, Elements of Information Theory, Chapter 14",
        ],
        workedExample:
            "Parsing 1011 gives the phrases 1, 0 and 11: the last phrase copies the earlier 1 and appends a new 1. That is three phrases. Parsing 0001 gives 0 and 001, only two phrases, because the long run of zeros can be copied from the past.",
    },
    id: "lempel-ziv-complexity",
    name: "Lempel-Ziv Complexity (LZ76)",
    category: "information-theory",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { text: "1011010101" },
    visualType: "text",
    run,
    pseudocode: [
        "input: string s of length n",
        "set pointer i = 0 and phrase count c = 0",
        "grow the shortest candidate s[i..i+k-1] not seen in s[0..i+k-2]",
        "emit the new phrase and advance i by its length",
        "increment c and mark the parsed prefix",
        "continue until i reaches n",
        "done: c is the Lempel-Ziv complexity",
    ],
};

export default module;
