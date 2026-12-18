/**
 * cologne-phonetics.ts – Kölner Phonetik (Cologne phonetics)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cologne phonetics turns a word into a digit string that approximates how it
 * sounds in German. Each letter is mapped to a phonetic digit using its left
 * and right neighbors, silent H is dropped, runs of equal digits are collapsed
 * to one, and every zero (vowels and Y) is removed at the end. The result is a
 * compact key used for fuzzy name matching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass for the mapping, one for collapsing, one for zeros
 *   Space: O(n) for the intermediate digit string
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The letter being translated is YELLOW (comparing).
 *   - Letters already translated are GREEN (sorted).
 *   - The final frame shows the whole word settled with its code in the
 *     description.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text string.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/** Keep only the letters A-Z, uppercased. */
function normalize(text: string): string {
    return text.toUpperCase().replace(/[^A-Z]/g, "");
}

/**
 * Phonetic digit for the letter at position i, using its neighbors.
 *
 * @param word Uppercased letters only.
 * @param i Index of the letter.
 * @returns The digit string (empty for silent H).
 */
function letterCode(word: string, i: number): string {
    const ch = word[i] ?? "";
    const prev = i > 0 ? (word[i - 1] ?? "") : "";
    const next = i + 1 < word.length ? (word[i + 1] ?? "") : "";

    if ("AEIJOUY".includes(ch)) return "0";
    switch (ch) {
        case "H":
            return "";
        case "B":
            return "1";
        case "P":
            return next === "H" ? "3" : "1";
        case "D":
        case "T":
            return next.length > 0 && "CSZ".includes(next) ? "8" : "2";
        case "F":
        case "V":
        case "W":
            return "3";
        case "G":
        case "K":
        case "Q":
            return "4";
        case "C":
            // C sounds like a hiss after S/Z or before S/Z; otherwise it is a hard 4.
            return (prev.length > 0 && "SZ".includes(prev)) ||
                (next.length > 0 && "SZ".includes(next))
                ? "8"
                : "4";
        case "X":
            return prev === "C" || prev === "K" ? "8" : "48";
        case "L":
            return "5";
        case "M":
        case "N":
            return "6";
        case "R":
            return "7";
        case "S":
        case "Z":
            return "8";
        default:
            return "";
    }
}

/** Collapse consecutive equal digits (empty entries are skipped). */
function collapse(raw: string): string {
    let out = "";
    for (const digit of raw) {
        if (digit.length === 0) continue;
        if (out.length === 0 || out[out.length - 1] !== digit) out += digit;
    }
    return out;
}

/**
 * The Cologne phonetics generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const original = typeof task.text === "string" ? task.text : "Müller-Lüdenscheidt";
    const word = normalize(original);

    let step = 0;

    // Frame 0: the untouched word.
    yield {
        stepNumber: step,
        entities: makeText(original),
        edges: [],
        description: `Cologne phonetics for "${original}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { normalized: word },
    };
    step += 1;

    if (word.length === 0) {
        yield {
            stepNumber: step,
            entities: makeText(original),
            edges: [],
            description: `"${original}" has no letters A-Z, so the code is empty.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { code: "" },
        };
        return;
    }

    // Map every letter, one frame per letter.
    const raw: string[] = [];
    for (let i = 0; i < word.length; i += 1) {
        const code = letterCode(word, i);
        raw.push(code);

        const states = new Map<number, EntityState>();
        for (let k = 0; k < i; k += 1) states.set(k, "sorted");
        states.set(i, "comparing");

        yield {
            stepNumber: step,
            entities: makeText(word, states),
            edges: [],
            description: `'${word[i]}' maps to ${code.length === 0 ? "silence (dropped)" : `'${code}'`}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { raw: raw.join(""), position: i },
        };
        step += 1;
    }

    // Collapse repeated digits.
    const collapsed = collapse(raw.join(""));
    yield {
        stepNumber: step,
        entities: makeText(word, new Map(word.split("").map((_, i) => [i, "highlight"]))),
        edges: [],
        description: `Raw digits ${raw.join("")} collapse to ${collapsed}.`,
        codeLineNumber: 2,
        layout: "text",
        meta: { raw: raw.join(""), collapsed },
    };
    step += 1;

    // Drop the zeros.
    const code = collapsed.replace(/0/g, "");
    yield {
        stepNumber: step,
        entities: makeText(word, new Map(word.split("").map((_, i) => [i, "highlight"]))),
        edges: [],
        description: `Removing the zero digits leaves ${code.length === 0 ? "(empty)" : code}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { collapsed, code },
    };
    step += 1;

    // Final summary.
    yield {
        stepNumber: step,
        entities: makeText(word, new Map(word.split("").map((_, i) => [i, "sorted"]))),
        edges: [],
        description: `Cologne code for "${original}": ${code.length === 0 ? "(empty)" : code}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { code },
    };
}

/** The Cologne phonetics module, registered with the engine. */
const module: AlgorithmModule = {
    id: "cologne-phonetics",
    name: "Cologne Phonetics",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Müller-Lüdenscheidt" },
    visualType: "text",
    run,
    pseudocode: [
        "normalize the word to uppercase letters A-Z",
        "map each letter to a digit using its left and right neighbors",
        "drop silent H and collapse runs of equal digits",
        "remove every zero digit",
        "return the remaining digit string as the phonetic code",
    ],
    education: {
        intuition:
            "Cologne phonetics scores how a German word sounds rather than how it is spelled. Consonants collapse into a handful of sound classes, vowels all become zero, and the zeros plus repeated neighbors are thrown away, so spellings that sound alike end up with the same key.",
        invariants: [
            "Every produced digit depends only on the letter and its immediate neighbors.",
            "After collapsing, no two adjacent digits are equal.",
            "After the final pass the code contains no zero digit.",
        ],
        correctness:
            "The mapping table assigns each letter its German sound class, and the neighbor rules resolve letters such as C, P, D, T, and X whose sound depends on context. Collapsing equal neighbors removes the redundancy of doubled letters, and deleting zeros removes vowels, which carry no consonant information. Words that differ only in vowels or doubled consonants therefore share a code.",
        complexityRationale:
            "Each of the three passes visits every character once, so the running time is linear in the word length; the raw and collapsed digit strings are the only storage and are also linear.",
        uses: [
            "Fuzzy matching of surnames in databases",
            "Deduplicating customer or patient records",
            "Search that tolerates spelling variants",
        ],
        references: [
            "Postel, Hans Joachim, Kölner Phonetik, 1969",
            "Levenshtein-style phonetic key comparison in record linkage literature",
        ],
        workedExample:
            'For "Hans" the letters map to 0, 6, 8 after the silent H is dropped; collapsing changes nothing and removing the zero leaves the code 68.',
    },
};

export default module;
