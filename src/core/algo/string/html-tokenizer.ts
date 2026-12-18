/**
 * html-tokenizer.ts – HTML Tokenizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HTML is scanned with a small state machine. In the data state ordinary text
 * is collected until a '<' appears. That '<' switches to the tag states, where
 * the tag name and its attributes are read up to '>'. Comments are a separate
 * state, and character references such as &amp; are decoded in text.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character is examined once
 *   Space: O(n) for the token list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The HTML source is drawn as character boxes.
 *   - The span being read is YELLOW (comparing).
 *   - Everything before the cursor is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Tag names are lowercased.
 *   - Quoted attribute values may contain '>' without ending the tag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Named character references understood by this tokenizer. */
const ENTITIES: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
};

/** A tag read from the source. */
interface Tag {
    end: number;
    closing: boolean;
    name: string;
    attrs: string[];
}

/** Decode the common named and numeric character references. */
function decodeEntities(text: string): string {
    const fromCode = (code: number, fallback: string): string =>
        Number.isFinite(code) && code >= 0 && code <= 0x10ffff
            ? String.fromCodePoint(code)
            : fallback;
    return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
        if (body.startsWith("#x") || body.startsWith("#X")) {
            return fromCode(parseInt(body.slice(2), 16), whole);
        }
        if (body.startsWith("#")) {
            return fromCode(parseInt(body.slice(1), 10), whole);
        }
        return ENTITIES[body.toLowerCase()] ?? whole;
    });
}

/** Read one tag starting at the '<' at `start`. */
function readTag(html: string, start: number): Tag {
    let i = start + 1;
    const closing = html[i] === "/";
    if (closing) i += 1;
    const nameStart = i;
    while (i < html.length && /[A-Za-z0-9-]/.test(html[i] ?? "")) i += 1;
    const name = html.slice(nameStart, i).toLowerCase();
    const attrs: string[] = [];

    while (i < html.length && html[i] !== ">") {
        if (/\s/.test(html[i] ?? "") || html[i] === "/") {
            i += 1;
            continue;
        }
        const attrStart = i;
        while (i < html.length && !/[\s=>/]/.test(html[i] ?? "")) i += 1;
        const attrName = html.slice(attrStart, i);
        if (!attrName) {
            i += 1;
            continue;
        }
        let j = i;
        while (j < html.length && /\s/.test(html[j] ?? "")) j += 1;
        let attrValue = "";
        if (html[j] === "=") {
            j += 1;
            while (j < html.length && /\s/.test(html[j] ?? "")) j += 1;
            const quote = html[j];
            if (quote === '"' || quote === "'") {
                const valueStart = j + 1;
                j = valueStart;
                while (j < html.length && html[j] !== quote) j += 1;
                attrValue = html.slice(valueStart, j);
                if (j < html.length) j += 1;
            } else {
                const valueStart = j;
                while (j < html.length && !/[\s>]/.test(html[j] ?? "")) j += 1;
                attrValue = html.slice(valueStart, j);
            }
            i = j;
        }
        attrs.push(attrValue ? `${attrName}="${attrValue}"` : attrName);
    }

    return { end: Math.min(i + 1, html.length), closing, name, attrs };
}

/**
 * Build the character entities for the current span.
 *
 * @param source The full HTML text.
 * @param from First character of the active span.
 * @param to One past the last character of the active span.
 * @param done When true every character is painted as consumed.
 */
function makeView(source: string, from: number, to: number, done: boolean): VisualEntity[] {
    return makeCharacters(source).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (done || index < from) state = "sorted";
        else if (index >= from && index < to) state = "comparing";
        return { ...char, state };
    });
}

/**
 * The HTML tokenizer generator.
 *
 * @param input `{ html }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { html?: string } | null) ?? {};
    const html =
        typeof task.html === "string"
            ? task.html
            : '<p class="lead">Hi &amp; <b>there</b></p><!-- note -->';

    const tokens: string[] = [];
    let pos = 0;
    let step = 0;

    const frame = (
        from: number,
        to: number,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(html, from, to, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { position: pos, tokens: tokens.slice() },
    });

    yield frame(0, 0, "Start in the data state at position 0.", 0);

    while (pos < html.length) {
        if (html.startsWith("<!--", pos)) {
            const close = html.indexOf("-->", pos + 4);
            const end = close === -1 ? html.length : close + 3;
            const body = html.slice(pos + 4, close === -1 ? html.length : close);
            tokens.push(`comment:${body}`);
            yield frame(pos, end, `Read a comment: "${body.trim()}".`, 8);
            pos = end;
        } else if (html[pos] === "<") {
            const tagStart = pos;
            yield frame(tagStart, tagStart + 1, "Saw '<': enter the tag-open state.", 1);
            const tag = readTag(html, tagStart);
            yield frame(
                tagStart,
                Math.min(tagStart + tag.name.length + 1, html.length),
                `Read the ${tag.closing ? "end" : "start"} tag name "${tag.name}".`,
                2,
            );
            yield frame(
                tagStart,
                tag.end,
                `Read ${tag.attrs.length} attribute(s): ${tag.attrs.join(" ") || "none"}.`,
                3,
            );
            tokens.push(
                `${tag.closing ? "end" : "start"}:${tag.name}${tag.attrs.length > 0 ? `[${tag.attrs.join(",")}]` : ""}`,
            );
            pos = tag.end;
            yield frame(
                tagStart,
                tag.end,
                `Emit the ${tag.closing ? "end" : "start"} tag token and return to data.`,
                5,
            );
        } else {
            const start = pos;
            const next = html.indexOf("<", pos);
            const end = next === -1 ? html.length : next;
            const raw = html.slice(start, end);
            const decoded = decodeEntities(raw);
            tokens.push(`text:${decoded}`);
            yield frame(start, end, "Read text until the next '<'.", 6);
            yield frame(start, end, `Decode references: "${raw}" becomes "${decoded}".`, 7);
            pos = end;
        }
        yield frame(pos, pos, "Back in the data state; repeat while input remains.", 4);
    }

    yield frame(html.length, html.length, `Done: ${tokens.length} token(s).`, 9, true);
}

/** The HTML tokenizer module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "HTML is easiest to read as a state machine. Most of the document is text, and a single '<' is enough to switch into tag mode. Once inside a tag, the scanner reads a name and then attribute pairs until '>', after which it falls back to text. Comments are a special case that begins with '<!--'.",
        invariants: [
            "Every character before the cursor has been assigned to exactly one token.",
            "The cursor only moves forward.",
            "A quoted attribute value is consumed whole, even if it contains '>'.",
        ],
        correctness:
            "The scanner dispatches on the first characters at the cursor: '<!--' starts a comment, '<' starts a tag, and anything else is text. Each branch consumes exactly the characters that belong to its construct and advances the cursor to the end of them. Since the input is finite and the cursor strictly increases, the loop terminates with a complete token list.",
        complexityRationale:
            "Each branch advances the cursor past the characters it examined, and no character is revisited, so the total work is linear. The token list stores each token once, and the frame entities are rebuilt from the source, which is also linear per frame but does not change the asymptotic bound.",
        uses: [
            "The first stage of an HTML parser",
            "Sanitizers that need to inspect tags and attributes",
            "Syntax highlighting and template linting",
        ],
        references: [
            "WHATWG HTML Living Standard, section 13.2 (parsing HTML documents)",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 3 (lexical analysis)",
        ],
        workedExample:
            '<p class="lead">Hi &amp; <b>there</b></p> yields a start tag p with class="lead", the text Hi &, a start tag b, the text there, an end tag b, and an end tag p.',
    },
    id: "html-tokenizer",
    name: "HTML Tokenizer",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { html: '<p class="lead">Hi &amp; <b>there</b></p><!-- note -->' },
    visualType: "text",
    run,
    pseudocode: [
        "start in the data state at position 0",
        "on '<', enter the tag-open state",
        "read the tag name (start or end tag)",
        "read attribute names and values until '>'",
        "repeat until the end of the input",
        "emit the tag token and return to the data state",
        "in the data state, read text until the next '<'",
        "decode character references in text, such as &amp;",
        "on '<!--', read until '-->' and emit a comment token",
        "done: return the tokens",
    ],
};

export default module;
