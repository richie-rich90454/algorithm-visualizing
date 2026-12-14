/**
 * sentence-boundary-detection.ts - Split prose into sentences.
 *
 * Terminators are ".", "!", and "?". A run of terminators is followed by any
 * closing quotes or brackets and then by spaces. A period does not end a
 * sentence when it sits inside a number, after an initial, after a known
 * abbreviation, or before a lowercase word; every other terminator ends one.
 * Paragraph separators always end a sentence, and the text after the last
 * terminator is a final sentence.
 *
 *   Time:  O(n) for a text of n characters
 *   Space: O(n) for the sentences
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ABBREVIATIONS = new Set([
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e", "cf",
    "fig", "no", "vol", "p", "pp", "inc", "ltd", "co", "corp", "dept", "approx", "a.m", "p.m",
]);

const CLOSERS = ")]}\"'”’";
const PARAGRAPH = "\n\r\u2028\u2029";

function wordBefore(text: string, index: number): string {
    const match = /([A-Za-z.]+)$/.exec(text.slice(0, index));
    return (match?.[1] ?? "").toLowerCase();
}

interface Event {
    line: number;
    index: number;
    description: string;
}

interface Split {
    sentences: string[];
    events: Event[];
}

function splitSentences(text: string): Split {
    const sentences: string[] = [];
    const events: Event[] = [];
    let start = 0;
    let index = 0;

    const note = (line: number, at: number, description: string): void => {
        events.push({ line, index: at, description });
    };
    const commit = (end: number, line: number, description: string): void => {
        note(line, end, description);
        const sentence = text.slice(start, end).trim();
        if (sentence.length > 0) sentences.push(sentence);
    };

    while (index < text.length) {
        const ch = text[index] as string;
        if (PARAGRAPH.includes(ch)) {
            commit(index, 1, "A paragraph separator ends the current sentence.");
            index += 1;
            start = index;
            continue;
        }
        if (ch === "." || ch === "!" || ch === "?") {
            let end = index;
            while (end < text.length && ".!?".includes(text[end] as string)) end += 1;
            while (end < text.length && CLOSERS.includes(text[end] as string)) end += 1;
            let next = end;
            while (next < text.length && /\s/.test(text[next] as string) && !PARAGRAPH.includes(text[next] as string)) next += 1;

            note(2, end, "Read the terminator run and any closing quotes or brackets.");
            note(3, next, "Skip the spaces that follow the terminator.");

            const terminator = text[end - 1] as string;
            const following = text[next];
            let breakHere = true;
            let reason = "The terminator ends the sentence.";
            if (terminator === ".") {
                if (following !== undefined && /[0-9]/.test(following) && /[0-9]/.test(text[index - 1] ?? "")) {
                    breakHere = false;
                    reason = "A period between digits is a decimal point.";
                } else if (following !== undefined && /[a-z]/.test(following)) {
                    breakHere = false;
                    reason = "A lowercase word continues the sentence.";
                } else if (ABBREVIATIONS.has(wordBefore(text, index))) {
                    breakHere = false;
                    reason = `"${wordBefore(text, index)}" is a known abbreviation.`;
                } else if (/^[A-Z]$/.test(text[index - 1] ?? "") && following !== undefined && /[A-Z]/.test(following)) {
                    breakHere = false;
                    reason = "A single capital letter is an initial.";
                }
            }

            if (breakHere) {
                commit(end, 5, reason);
                start = next;
            } else {
                note(4, index, reason);
            }
            index = next;
            continue;
        }
        index += 1;
    }

    if (start < text.length) commit(text.length, 6, "The text after the last terminator is a final sentence.");
    return { sentences, events };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { text?: string } | null) ?? {};
    const text = typeof cfg.text === "string" && cfg.text.length > 0
        ? cfg.text.slice(0, 120)
        : "Dr. Smith paid 3.50 dollars. He left!\nReally? Yes";
    const result = splitSentences(text);
    const chars = text.split("");
    let step = 0;
    let focus = -1;

    const frame = (line: number, description: string, meta: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = chars.map((ch, index) => ({
            id: `ch-${index}`,
            type: "character" as const,
            label: ch === "\n" ? "\\n" : ch,
            value: ch,
            state: (index === focus ? "active" : index < focus ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, code: ch.charCodeAt(0) },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { text, sentences: result.sentences.slice(), ...meta },
        };
    };

    yield frame(0, "Start a segment at the beginning of the text.", { phase: "setup" });
    step += 1;

    for (const event of result.events) {
        focus = Math.min(event.index, Math.max(0, chars.length - 1));
        yield frame(event.line, event.description, { index: event.index });
        step += 1;
    }

    focus = -1;
    yield frame(7, `Done: ${result.sentences.length} sentence(s).`, { count: result.sentences.length });
}

const mod: AlgorithmModule = {
    id: "sentence-boundary-detection",
    name: "Sentence Boundary Detection",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Dr. Smith paid 3.50 dollars. He left!\nReally? Yes" },
    visualType: "text",
    run,
    pseudocode: [
        "start a segment at the beginning of the text",
        "on a paragraph separator, end the segment",
        "on a terminator, consume the run and any closing quotes or brackets",
        "skip the spaces that follow",
        "for a period, keep going after a decimal, an initial, an abbreviation, or a lowercase word",
        "otherwise end the segment after the terminator",
        "after the last character, end the final segment",
        "done: report the sentences",
    ],
    education: {
        intuition:
            "Sentence splitting looks easy until decimals, initials, and abbreviations appear. The scanner treats a run of terminators as a candidate boundary, then looks at the trailing closers, the spaces, and the next word before deciding. A short abbreviation list and a few context checks suppress the false boundaries that a naive split on periods would create.",
        invariants: [
            "Each reported sentence is a non-empty trimmed slice of the original text.",
            "Sentences are reported in text order and do not overlap.",
            "A boundary is only placed after a terminator run, a paragraph separator, or the end of the text.",
        ],
        correctness:
            "The loop advances the index on every iteration, so it terminates. Whenever a terminator run is found, the candidate end includes all terminators and closers, and the decision either commits the segment and resumes after the following spaces or keeps the segment open. The context tests only suppress a break for clear continuation cases, so the result is a deterministic partition of the text into sentence-like units. Paragraph separators and the tail after the last terminator are handled explicitly, so no text is dropped.",
        complexityRationale:
            "Each character is inspected a constant number of times: the main scan moves forward, and the terminator lookahead only walks over the run, the closers, and the spaces belonging to that boundary. The abbreviation lookup is a hash-set check. Storing the sentences and the character list is linear space.",
        uses: [
            "Preprocessing text for translation and summarization",
            "Building sentence-level indexes and concordances",
            "Teaching tokenization and context-sensitive rules",
        ],
        references: [
            "The Unicode Standard, Text Segmentation (UAX #29), sentence boundary rules",
            "Kiss and Strunk, Unsupervised Multilingual Sentence Boundary Detection, Computational Linguistics, 2006",
            "Palmer and Hearst, Adaptive Multilingual Sentence Boundary Disambiguation, Computational Linguistics, 1997",
        ],
        workedExample:
            "\"Dr. Smith paid 3.50 dollars. He left!\" yields two sentences: \"Dr. Smith paid 3.50 dollars.\" and \"He left!\". The period after Dr is suppressed by the abbreviation list, and the period in 3.50 is suppressed because it sits between digits.",
    },
};

export default mod;
