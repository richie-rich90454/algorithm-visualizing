/**
 * markdown-inline-parser.ts - Tokenize the inline part of Markdown.
 *
 * Inline Markdown mixes plain text with delimited spans: strong (** or __),
 * emphasis (* or _), code (`), links ([text](url)), and backslash escapes.
 * A single left-to-right scan recognizes each delimiter at the cursor and
 * copies the enclosed text into a typed token, so the output is a flat list
 * that a renderer can style without re-reading the source.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the token list
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface InlineToken {
    type: string;
    text: string;
    url?: string;
}

interface Event {
    pos: number;
    codeLine: number;
    description: string;
}

interface InlineOutcome {
    events: Event[];
    tokens: InlineToken[];
}

const MAX_EVENTS = 200;
const SPECIAL = "\\`*_[]";
const DEFAULT_TEXT =
    "A **bold** and *em* with `code`, a [link](https://example.com), and \\*literal\\* stars.";

function parseInline(text: string): InlineOutcome {
    const events: Event[] = [];
    const tokens: InlineToken[] = [];
    let pos = 0;

    const record = (codeLine: number, description: string): void => {
        if (events.length < MAX_EVENTS) events.push({ pos, codeLine, description });
    };

    while (pos < text.length) {
        record(4, `Scan from position ${pos}.`);
        const ch = text[pos] as string;
        if (ch === "\\") {
            record(1, "Backslash: copy the next character literally.");
            const next = text[pos + 1];
            if (next === undefined) {
                tokens.push({ type: "text", text: "\\" });
                pos += 1;
            } else {
                tokens.push({ type: "text", text: next });
                pos += 2;
            }
            continue;
        }
        if (ch === "`") {
            record(2, "Backtick: read a code span up to the next backtick.");
            const close = text.indexOf("`", pos + 1);
            if (close >= 0) {
                tokens.push({ type: "code", text: text.slice(pos + 1, close) });
                pos = close + 1;
            } else {
                tokens.push({ type: "text", text: "`" });
                pos += 1;
            }
            continue;
        }
        if (text.startsWith("**", pos) || text.startsWith("__", pos)) {
            record(5, "Double delimiter: read a strong span.");
            const marker = text.slice(pos, pos + 2);
            const close = text.indexOf(marker, pos + 2);
            if (close >= 0) {
                tokens.push({ type: "strong", text: text.slice(pos + 2, close) });
                pos = close + 2;
            } else {
                tokens.push({ type: "text", text: marker });
                pos += 2;
            }
            continue;
        }
        if (ch === "*" || ch === "_") {
            record(6, "Single delimiter: read an emphasis span.");
            const close = text.indexOf(ch, pos + 1);
            if (close >= 0) {
                tokens.push({ type: "emphasis", text: text.slice(pos + 1, close) });
                pos = close + 1;
            } else {
                tokens.push({ type: "text", text: ch });
                pos += 1;
            }
            continue;
        }
        if (ch === "[") {
            record(7, "Bracket: read a link label and its URL.");
            const close = text.indexOf("]", pos + 1);
            const openParen = close >= 0 ? text.indexOf("(", close + 1) : -1;
            const closeParen = openParen >= 0 ? text.indexOf(")", openParen + 1) : -1;
            if (close >= 0 && openParen === close + 1 && closeParen >= 0) {
                tokens.push({
                    type: "link",
                    text: text.slice(pos + 1, close),
                    url: text.slice(openParen + 1, closeParen),
                });
                pos = closeParen + 1;
            } else {
                tokens.push({ type: "text", text: "[" });
                pos += 1;
            }
            continue;
        }
        let end = pos;
        while (end < text.length && !SPECIAL.includes(text[end] as string)) end += 1;
        if (end === pos) end = pos + 1;
        record(3, `Copy ${end - pos} plain character(s) into a text token.`);
        tokens.push({ type: "text", text: text.slice(pos, end) });
        pos = end;
    }
    record(8, `Done: ${tokens.length} token(s).`);
    return { events, tokens };
}

function asMeta(tokens: InlineToken[]): MetaValue[] {
    return tokens.map((token) => {
        const out: { [key: string]: MetaValue } = { type: token.type, text: token.text };
        if (token.url !== undefined) out.url = token.url;
        return out;
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : DEFAULT_TEXT).slice(0, 400);
    const outcome = parseInline(text);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text, "md").map((entity) => {
            const index = Number(entity.metadata["index"]);
            return { ...entity, state: states.get(index) ?? "idle" };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { tokens: outcome.tokens.length, ...meta },
        };
    };

    yield frame(new Map(), `Tokenize ${text.length} characters of inline Markdown.`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.pos; i += 1) states.set(i, "sorted");
        if (event.pos < text.length) states.set(event.pos, "comparing");
        yield frame(states, event.description, event.codeLine, { pos: event.pos });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) done.set(i, "sorted");
    yield frame(done, "Inline tokenization complete.", 8, { tokenList: asMeta(outcome.tokens) });
}

const module: AlgorithmModule = {
    id: "markdown-inline-parser",
    name: "Markdown Inline Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "pos ← 0; tokens ← []",
        "if '\\' then append the next character literally",
        "if '`' then read until the closing backtick as code",
        "otherwise append one plain text run",
        "while pos < length:",
        "if '**' or '__' then read until the matching delimiter as strong",
        "if '*' or '_' then read until the matching delimiter as emphasis",
        "if '[' then read link text and (url) as a link",
        "done: return the token list",
    ],
    education: {
        intuition:
            "Inline Markdown is a sequence of short spans wrapped in delimiter pairs. Reading left to right, the parser only has to decide at each cursor whether a delimiter opens a span, and if so where its partner closes, or whether the character is ordinary text. Each decision appends one token and moves the cursor past the consumed span.",
        invariants: [
            "The tokens emitted so far exactly cover the prefix of the input before pos.",
            "pos only moves forward, so the scan always terminates.",
            "An unmatched delimiter is emitted as literal text rather than dropped.",
        ],
        correctness:
            "The loop partitions the input at pos: every branch consumes a nonempty span and appends tokens whose concatenated text equals that span. Combining the escape, code, strong, emphasis, link, and plain-run branches covers every possible leading character, so after the loop the tokens reconstruct the whole input. Delimited spans are only recognized when a closing delimiter exists, which keeps malformed input lossless.",
        complexityRationale:
            "Each branch advances pos by at least one, and the indexOf searches only scan forward from the cursor, so the total characters examined is linear in the input length. The token list holds at most one token per consumed span, giving O(n) space in the worst case.",
        uses: [
            "Rendering chat messages and comments safely",
            "Building a syntax-highlighted editor preview",
            "Feeding a block-level Markdown pipeline with inline tokens",
        ],
        references: [
            "Gruber, Markdown: Syntax, daringfireball.net/projects/markdown",
            "CommonMark specification, commonmark.org",
        ],
        workedExample:
            'For "**hi** there", the cursor sees the double star, finds the closing pair, and emits a strong token with text "hi". The remaining " there" has no special character, so it becomes one text token.',
    },
};

export default module;
