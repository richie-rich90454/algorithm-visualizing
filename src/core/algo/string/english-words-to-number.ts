/**
 * english-words-to-number.ts – English Number Words to Integer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reads a number written in English, such as "one hundred twenty three
 * thousand four hundred", and turns it back into an integer. Small words
 * (zero through ninety) build a current group, "hundred" multiplies that
 * group, and a scale word (thousand, million, ...) commits the group into the
 * running total. "And" is filler, and "minus" or "negative" flips the sign.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(w) for w words
 *   Space: O(w) for the token list and the display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The phrase and the running value share one text row.
 *   - The word being read is YELLOW (comparing); earlier words are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The current group is always less than one thousand after a scale.
 *   - The total is always a multiple of the last scale committed.
 *   - Unknown words never change the value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Values of the small number words. */
const SMALL: Record<string, number> = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
};

/** Values of the scale words. */
const SCALE: Record<string, number> = {
    thousand: 1_000,
    million: 1_000_000,
    billion: 1_000_000_000,
    trillion: 1_000_000_000_000,
};

/**
 * Build the character entities for the phrase and the running value.
 *
 * @param tokens The input words.
 * @param active Index of the word being read, or -1.
 * @param value The running integer value.
 */
function view(tokens: string[], active: number, value: number): VisualEntity[] {
    const phrase = tokens.join(" ");
    const display = `${phrase} => ${value}`;
    let cursor = 0;
    const starts: number[] = [];
    for (const token of tokens) {
        starts.push(cursor);
        cursor += token.length + 1;
    }
    const valueStart = phrase.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < phrase.length) {
            const tokenIndex = starts.findIndex((start, i) => index >= start && index < start + (tokens[i]?.length ?? 0));
            if (tokenIndex === active) state = "comparing";
            else if (tokenIndex >= 0 && tokenIndex < active) state = "sorted";
        } else if (index >= valueStart) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The words-to-number generator.
 *
 * @param input `{ words }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { words?: string } | null) ?? {};
    const phrase =
        typeof task.words === "string"
            ? task.words
            : "minus one hundred twenty three thousand and four hundred fifty six";
    const tokens = phrase
        .toLowerCase()
        .replace(/-/g, " ")
        .replace(/[,.]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length > 0);

    let step = 0;
    let total = 0;
    let current = 0;
    let sign = 1;

    yield {
        stepNumber: step,
        entities: view(tokens, -1, 0),
        edges: [],
        description: `Read "${phrase}" from left to right.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { phrase, total, current, sign },
    };
    step += 1;

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i] as string;
        const small = SMALL[token];
        const scale = SCALE[token];
        const isHundred = token === "hundred";
        const isSign = token === "minus" || token === "negative";
        const isFiller = token === "and";
        const kind = isSign
            ? "sign"
            : isFiller
              ? "filler"
              : small !== undefined
                ? "small"
                : isHundred
                  ? "hundred"
                  : scale !== undefined
                    ? "scale"
                    : "unknown";

        yield {
            stepNumber: step,
            entities: view(tokens, i, sign * (total + current)),
            edges: [],
            description: `"${token}" is ${kind === "unknown" ? "not a number word" : `a ${kind} word`}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { token, kind, total, current, sign },
        };
        step += 1;

        if (small !== undefined) {
            current += small;
            yield {
                stepNumber: step,
                entities: view(tokens, i, sign * (total + current)),
                edges: [],
                description: `Add ${small}; the current group is ${current}.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { token, total, current, sign },
            };
            step += 1;
        } else if (isHundred) {
            current = (current === 0 ? 1 : current) * 100;
            yield {
                stepNumber: step,
                entities: view(tokens, i, sign * (total + current)),
                edges: [],
                description: `Multiply the group by 100; it is now ${current}.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { token, total, current, sign },
            };
            step += 1;
        } else if (scale !== undefined) {
            total += (current === 0 ? 1 : current) * scale;
            current = 0;
            yield {
                stepNumber: step,
                entities: view(tokens, i, sign * total),
                edges: [],
                description: `Commit the group at scale ${scale}; the total is ${total}.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { token, total, current, sign },
            };
            step += 1;
        } else if (isSign || isFiller) {
            if (isSign) sign = -1;
            yield {
                stepNumber: step,
                entities: view(tokens, i, sign * (total + current)),
                edges: [],
                description: isSign ? `Flip the sign to ${sign}.` : `Ignore the filler word "${token}".`,
                codeLineNumber: 5,
                layout: "text",
                meta: { token, total, current, sign },
            };
            step += 1;
        }
    }

    const value = sign * (total + current);
    yield {
        stepNumber: step,
        entities: view(tokens, tokens.length, value),
        edges: [],
        description: `"${phrase}" is ${value}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { phrase, value, total, current, sign },
    };
}

/** The words-to-number module, registered with the engine. */
const module: AlgorithmModule = {
    id: "english-words-to-number",
    name: "English Words to Number",
    category: "string",
    complexity: { time: "O(w)", space: "O(w)" },
    // A sign, a filler word, and several scales exercise every branch.
    defaultInput: { words: "minus one hundred twenty three thousand and four hundred fifty six" },
    visualType: "text",
    run,
    pseudocode: [
        "start with total 0, current 0, and a positive sign",
        "for each word, normalize hyphens and classify it",
        "a small number adds to the current group",
        "hundred multiplies the current group by 100",
        "a scale moves the group into the total and resets it",
        "minus or negative flips the sign; and is ignored",
        "done: return the sign times the total plus the current group",
    ],
    education: {
        intuition:
            "English number words are a mixed-radix notation. Small words accumulate inside a group, hundred rescales that group, and thousand or million commits it to a larger total. The words are read left to right just like the digits they stand for, so one pass with two accumulators is enough.",
        invariants: [
            "The current group is always the value of the words since the last scale word.",
            "The total is always a multiple of the most recent scale.",
            "Filler and unknown words leave both accumulators unchanged.",
        ],
        correctness:
            "Each small word adds its value to the group, which is exactly the sum of the words since the last scale. Multiplying by 100 for hundred matches the place value of the following words. A scale word multiplies the completed group by its scale and adds it to the total, and the final group is added at the end, so every word contributes exactly once with the right magnitude. The sign is applied last.",
        complexityRationale:
            "Each word is classified with a constant-time map lookup and updates at most two integers. The token list and the rendered text are linear in the number of words, so time and space are both O(w).",
        uses: [
            "Voice and chat interfaces that accept spoken numbers",
            "Parsing checks and invoices written in words",
            "Natural-language date and amount extraction",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 1, Section 4.1 (mixed-radix number systems)",
            "Garner, H. L. (1959). The residue number system. IRE Transactions on Electronic Computers",
            "Jurafsky & Martin, Speech and Language Processing, 3rd edition, Chapter 8 (sequence labeling)",
        ],
        workedExample:
            'For "one hundred twenty three thousand four hundred": hundred makes 100, twenty three adds to 123, thousand commits 123000, and four hundred adds 400 for 123400.',
    },
};

export default module;
