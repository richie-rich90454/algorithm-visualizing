/**
 * punkt-sentence-tokenizer.ts - Unsupervised sentence boundary detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Punkt splits running text into sentences without a trained tagger. It walks
 * the word tokens, treats "?" and "!" as unconditional boundaries, and decides
 * for a period by asking two questions: is the token a known abbreviation, and
 * does the next token start lowercase? A period is a boundary only when the
 * answer to both is no (or the text ends). This is the decision core of the
 * Punkt algorithm described by Kiss and Strunk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over n characters, since every token is inspected once
 *   Space: O(n) for the token list, boundary list, and frame entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The token under decision is YELLOW (comparing).
 *   - A confirmed sentence end is GREEN (sorted).
 *   - The rest of the text stays IDLE.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PunktInput {
    text: string;
    abbreviations: string[];
}

interface Token {
    word: string;
    start: number;
    end: number;
}

/**
 * Build one character entity per character of the text.
 *
 * @param text The running text.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState>): VisualEntity[] {
    return text.split("").map((char, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Split text into whitespace-delimited tokens while keeping their offsets. */
function tokenize(text: string): Token[] {
    const tokens: Token[] = [];
    const pattern = /\S+/g;
    let match = pattern.exec(text);
    while (match !== null) {
        tokens.push({ word: match[0], start: match.index, end: match.index + match[0].length });
        match = pattern.exec(text);
    }
    return tokens;
}

/**
 * The Punkt-style sentence splitter generator.
 *
 * @param input `{ text, abbreviations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<PunktInput> | null) ?? {};
    const text = task.text ?? "Dr. Smith left the lab. The door was locked. he checked it. Was it safe?";
    const abbreviations = task.abbreviations ?? ["Dr."];
    const abbrevSet = new Set(abbreviations.map((entry) => entry.toLowerCase()));
    const tokens = tokenize(text);

    const boundaries: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text, new Map()),
        edges: [],
        description: `Split ${tokens.length} tokens into sentences; ${abbrevSet.size} abbreviation(s) known.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { tokens: tokens.length, boundaries: [], sentences: 0 },
    };
    step += 1;

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i]!;
        const next = tokens[i + 1];
        const last = token.word.slice(-1);
        let boundary = false;
        let line = 5;

        if (last === "!" || last === "?") {
            boundary = true;
            line = 1;
        } else if (last === ".") {
            if (abbrevSet.has(token.word.toLowerCase())) {
                line = 2;
            } else if (next !== undefined && /^[a-z]/.test(next.word)) {
                line = 3;
            } else {
                boundary = true;
                line = 4;
            }
        }

        if (boundary) {
            boundaries.push(token.end);
        }

        const states = new Map<number, EntityState>();
        for (const offset of boundaries) {
            states.set(Math.max(0, offset - 1), "sorted");
        }
        for (let k = token.start; k < token.end; k += 1) {
            states.set(k, "comparing");
        }

        const sentenceCount = boundaries.length + (boundaries.at(-1) === text.length ? 0 : 1);
        yield {
            stepNumber: step,
            entities: makeText(text, states),
            edges: [],
            description: boundary
                ? `"${token.word}" ends a sentence at offset ${token.end}.`
                : `"${token.word}" keeps the sentence open.`,
            codeLineNumber: line,
            layout: "text",
            meta: { token: i, boundaries: boundaries.slice(), sentences: sentenceCount },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (const offset of boundaries) {
        finalStates.set(Math.max(0, offset - 1), "sorted");
    }
    const sentenceCount = boundaries.length + (boundaries.at(-1) === text.length ? 0 : 1);
    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description: `Done: ${sentenceCount} sentence(s), ${boundaries.length} boundary offset(s).`,
        codeLineNumber: 6,
        layout: "text",
        meta: { boundaries: boundaries.slice(), sentences: sentenceCount, done: true },
    };
}

const module: AlgorithmModule = {
    id: "punkt-sentence-tokenizer",
    name: "Punkt Sentence Tokenizer",
    category: "natural-language-processing",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        text: "Dr. Smith left the lab. The door was locked. he checked it. Was it safe?",
        abbreviations: ["Dr."],
    },
    visualType: "text",
    run,
    pseudocode: [
        "split the text into word tokens and record their offsets",
        "treat a token ending in ? or ! as an unconditional sentence boundary",
        "for a token ending in . check whether it is a known abbreviation",
        "otherwise check whether the next token starts with a lowercase letter",
        "record a boundary when the period is not an abbreviation and the next token is capitalized or absent",
        "keep the sentence open for ordinary words and lowercase continuations",
        "done: emit the sentence spans and boundary offsets",
    ],
    education: {
        intuition:
            "Sentence splitting looks trivial until abbreviations, initials, and lowercase continuations appear. Punkt decides each period locally: a known abbreviation or a lowercase next token means the sentence continues, while any other period (or a question or exclamation mark) closes it.",
        invariants: [
            "Boundary offsets are always the end offset of a token, so the spans partition the original text.",
            "A token in the abbreviation set never produces a boundary.",
            "A period followed by a lowercase token never produces a boundary.",
        ],
        correctness:
            "Every character belongs to exactly one span because each boundary is a token end and the final span runs to the end of the text; concatenating the spans therefore reconstructs the input. The rules are applied in a fixed priority order (terminal mark, abbreviation, lowercase lookahead, capitalized lookahead), so each decision is deterministic and explainable.",
        complexityRationale:
            "Tokenization scans the text once, and each token is examined a constant number of times with constant-time set and regex checks, giving O(n) time. The token list and the per-frame entity arrays each hold O(n) items.",
        uses: [
            "Preprocessing for machine translation and summarization corpora",
            "Splitting documents into sentences for tagging and parsing",
            "Building sentence-level indexes for search",
        ],
        references: [
            "Kiss and Strunk, Unsupervised Multilingual Sentence Boundary Detection, Computational Linguistics, 2006",
            "Bird, Klein, and Loper, Natural Language Processing with Python, O'Reilly, 2009",
        ],
        workedExample:
            "In \"Dr. Smith left. he checked it.\" the token \"Dr.\" is an abbreviation so it stays open, \"left.\" is followed by lowercase \"he\" so it also stays open, and \"it.\" at the end closes the sentence. The result is a single span covering the whole string.",
    },
};

export default module;
