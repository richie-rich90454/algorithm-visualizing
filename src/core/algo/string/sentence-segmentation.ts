/**
 * sentence-segmentation.ts – Sentence Boundaries (UAX #29 style)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Splits running text into sentences by scanning for terminal marks (. ! ?),
 * consuming any trailing closing punctuation, and then deciding whether the
 * mark really ends a sentence. A dot inside a decimal or after a known
 * abbreviation does not break; a terminal followed by whitespace or the end of
 * the text does. This is the sentence-level companion to the word, grapheme,
 * and line-breaking rules already in the library.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the sentence list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The text is drawn as character boxes (text layout).
 *   - The current sentence is BLUE (highlight).
 *   - The terminal mark under inspection is YELLOW (active).
 *   - Finished sentences are GREEN (sorted); a suppressed dot is ORANGE
 *     (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every index is visited once.
 *   - The sentences, in order, cover the text exactly once when trimmed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const ABBREVIATIONS = new Set([
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "fig", "no",
    "inc", "ltd", "co", "dept", "est", "approx", "jan", "feb", "mar", "apr",
    "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec", "mon", "tue", "wed",
    "thu", "fri", "sat", "sun", "a.m", "p.m", "e.g", "i.e", "u.s",
]);

function isTerminal(ch: string): boolean {
    return ch === "." || ch === "!" || ch === "?";
}

function isClosing(ch: string): boolean {
    return ch === "\"" || ch === "'" || ch === ")" || ch === "]" || ch === "}";
}

function isSpace(ch: string): boolean {
    return /\s/.test(ch);
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The Sentence Segmentation generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "Dr. Smith paid 3.14 dollars, e.g. in coins. Was she late? No!";
    const n = text.length;

    const boundaries: number[] = [];
    const sentences: string[] = [];
    let start = 0;
    let i = 0;
    let step = 0;
    let focus = -1;
    let suppressed = false;

    const frame = (line: number, description: string, meta: Record<string, number | string | boolean | string[]> = {}): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let t = 0; t < start; t += 1) states.set(t, "sorted");
        for (let t = start; t <= Math.max(start, i); t += 1) states.set(t, "highlight");
        if (focus >= 0) states.set(focus, suppressed ? "comparing" : "active");
        return {
            stepNumber: step,
            entities: makeText(text, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { boundaries: [...boundaries], sentences: [...sentences], start, i, ...meta },
        };
    };

    yield frame(0, "Start at index 0 with the first sentence open.");
    step += 1;

    while (i < n) {
        if (!isTerminal(text[i] as string)) {
            i += 1;
            continue;
        }

        focus = i;
        suppressed = false;
        let j = i + 1;
        while (j < n && isTerminal(text[j] as string)) j += 1;
        while (j < n && isClosing(text[j] as string)) j += 1;
        yield frame(1, `Terminal at ${i}: look ahead past punctuation and closers to index ${j}.`, { terminal: i, end: j });
        step += 1;

        let reason = "";
        if (j < n && !isSpace(text[j] as string)) {
            reason = "more text follows without a space";
        } else if (text[i] === "." && j === i + 1) {
            const before = i > 0 ? text[i - 1] ?? "" : "";
            const after = i + 1 < n ? text[i + 1] ?? "" : "";
            if (/\d/.test(before) && /\d/.test(after)) reason = "decimal number";
            const token = /([A-Za-z]+(?:\.[A-Za-z]+)*)\.$/.exec(text.slice(0, i + 1))?.[1]?.toLowerCase() ?? "";
            if (token.length > 0) {
                const last = token.split(".").pop() ?? "";
                if (ABBREVIATIONS.has(token) || ABBREVIATIONS.has(last)) reason = `abbreviation "${token}"`;
                if (token.length === 1 && i + 2 < n && /[A-Z]/.test(text[i + 2] ?? "")) reason = `initial "${token}."`;
            }
        }

        if (reason.length > 0) {
            suppressed = true;
            yield frame(2, `Do not break after ${i}: ${reason}.`, { reason });
            step += 1;
            i = j;
            continue;
        }

        boundaries.push(j);
        sentences.push(text.slice(start, j).trim());
        yield frame(3, `Close the sentence at ${j}: "${sentences[sentences.length - 1]}".`, { end: j });
        step += 1;

        start = j;
        while (start < n && isSpace(text[start] as string)) start += 1;
        i = start;
        yield frame(4, `Continue from index ${start}.`, {});
        step += 1;
    }

    const rest = text.slice(start).trim();
    if (rest.length > 0) sentences.push(rest);
    yield frame(5, `Done: ${sentences.length} sentence(s): ${sentences.map((s) => `"${s}"`).join(", ")}.`, { total: sentences.length });
}

/** The Sentence Segmentation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Sentence breaks are mostly terminal punctuation followed by space, but dots are overloaded: they end sentences, mark abbreviations, and separate decimal digits. The scanner therefore looks ahead past closing quotes and brackets, then vetoes the break for known abbreviations, single-letter initials, and digit-dot-digit patterns. Everything else that is followed by whitespace closes a sentence.",
        invariants: [
            "Every character before start belongs to a completed sentence.",
            "start is the first non-space character of the sentence currently being scanned.",
            "A boundary is recorded only when the terminal group is followed by whitespace or the end of the text."
        ],
        correctness: "The scan visits each index once and only records a boundary after a terminal group followed by whitespace, so no boundary can split a token. Abbreviation and decimal vetoes remove the ambiguous dot cases handled by the rule set. Slicing the text at the recorded boundaries and trimming yields an ordered partition of the text into non-empty sentences, which is exactly the intended segmentation.",
        complexityRationale: "Each character is inspected a constant number of times (the inner loops only skip terminal or closing characters that are then jumped over), so the scan is linear. The sentence list and the per-frame character entities account for O(n) space.",
        uses: [
            "Preprocessing for machine translation and summarization",
            "Readability metrics and grammar checking",
            "Splitting subtitles, transcripts, and legal text into sentences",
            "Feeding sentence-level embeddings to language models"
        ],
        references: [
            "Unicode Consortium, 'Unicode Text Segmentation', UAX #29",
            "Kiss and Strunk, 'Unsupervised Multilingual Sentence Boundary Detection', Computational Linguistics, 2006",
            "Palmer and Hearst, 'Adaptive Multilingual Sentence Boundary Disambiguation', Computational Linguistics, 1997"
        ],
        workedExample: "For \"Dr. Smith paid 3.14 dollars, e.g. in coins. Was she late? No!\": the dots after Dr, 3.14, and e.g are suppressed, so the first sentence ends after coins. The question mark and exclamation mark each close a sentence, giving three sentences in total."
    },
    id: "sentence-segmentation",
    name: "Sentence Segmentation",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Dr. Smith paid 3.14 dollars, e.g. in coins. Was she late? No!" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character; keep the current sentence start",
        "when a terminal mark (. ! ?) is found, look past closing quotes and brackets",
        "ignore the dot of a known abbreviation, a single-letter initial, or a decimal number",
        "if whitespace or the end follows, close the sentence at that point",
        "continue from the next non-space character",
        "done: return the sentence spans",
    ],
};

export default module;
