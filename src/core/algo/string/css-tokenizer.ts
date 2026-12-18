/**
 * css-tokenizer.ts – CSS Tokenization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Turns a CSS stylesheet into a stream of tokens following the CSS Syntax
 * rules: identifiers, functions, at-keywords, hashes, strings, numbers,
 * dimensions, percentages, url tokens, punctuation, and delimiters. Whitespace
 * and comments are consumed between tokens, and escapes let an identifier
 * contain almost any character. The tokenizer is the front end every CSS
 * parser, linter, and minifier shares.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters
 *   Space: O(n) for the token list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The stylesheet and the token produced at each step share one text row.
 *   - The source range being consumed is YELLOW (comparing).
 *   - Earlier text is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every character belongs to exactly one token or is skipped as trivia.
 *   - Concatenating the token texts reproduces the source when it has no
 *     comments.
 *   - Escapes are decoded once, in the tokenizer, never in the parser.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One CSS token. */
interface CssToken {
    type: string;
    value: string;
    unit?: string;
    text: string;
    start: number;
    end: number;
}

/** Whether a character can start a CSS name. */
function isNameStart(char: string): boolean {
    return /[A-Za-z_]/.test(char) || char.charCodeAt(0) >= 0x80;
}

/** Whether a character can continue a CSS name. */
function isName(char: string): boolean {
    return isNameStart(char) || /[0-9-]/.test(char);
}

/**
 * Build the character entities for the stylesheet and a result summary.
 *
 * @param source The CSS text.
 * @param activeStart First source index to highlight.
 * @param activeEnd One past the last source index to highlight.
 * @param result Compact summary shown after the arrow.
 */
function view(
    source: string,
    activeStart: number,
    activeEnd: number,
    result: string,
): VisualEntity[] {
    const display = `${source} => ${result}`;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < source.length) {
            state = index >= activeStart && index < activeEnd ? "comparing" : "sorted";
        } else if (index > source.length + 3) {
            state = "sorted";
        }
        return { ...char, state };
    });
}

/** Convert a token to a MetaValue-friendly record. */
function tokenMeta(token: CssToken): Record<string, MetaValue> {
    const record: Record<string, MetaValue> = {
        type: token.type,
        value: token.value,
        text: token.text,
    };
    if (token.unit !== undefined) record["unit"] = token.unit;
    return record;
}

/**
 * The CSS tokenizer generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string"
            ? task.text
            : '@media (min-width: 600px) { .card { color: #ff8800; content: "hi"; } }';

    const frames: VisualFrame[] = [];
    let step = 0;
    const push = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
        activeStart = -1,
        activeEnd = -1,
        result = "",
    ): void => {
        frames.push({
            stepNumber: step,
            entities: view(text, activeStart, activeEnd, result),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta,
        });
        step += 1;
    };

    push(`Tokenize the stylesheet ${JSON.stringify(text)}.`, 0, { text }, -1, -1, "start");

    const tokens: CssToken[] = [];
    let i = 0;
    const n = text.length;

    const isHex = (char: string): boolean => /[0-9a-fA-F]/.test(char);

    const consumeEscape = (): string => {
        // The caller guarantees text[i] is a backslash.
        i += 1;
        if (i >= n) return "";
        const char = text[i] as string;
        if (isHex(char)) {
            let hex = "";
            while (i < n && hex.length < 6 && isHex(text[i] as string)) {
                hex += text[i] as string;
                i += 1;
            }
            if (/\s/.test(text[i] ?? "")) i += 1;
            const code = Number.parseInt(hex, 16);
            return code === 0 || code > 0x10ffff ? "\uFFFD" : String.fromCodePoint(code);
        }
        i += 1;
        return char;
    };

    const consumeName = (): string => {
        let name = "";
        while (i < n) {
            const char = text[i] as string;
            if (isName(char)) {
                name += char;
                i += 1;
            } else if (char === "\\" && text[i + 1] !== "\n" && i + 1 < n) {
                name += consumeEscape();
            } else {
                break;
            }
        }
        return name;
    };

    const startsNumber = (at: number): boolean => {
        const char = text[at] ?? "";
        if (/[0-9]/.test(char)) return true;
        if (char === ".") return /[0-9]/.test(text[at + 1] ?? "");
        if (char === "+" || char === "-") {
            const next = text[at + 1] ?? "";
            return /[0-9]/.test(next) || (next === "." && /[0-9]/.test(text[at + 2] ?? ""));
        }
        return false;
    };

    while (i < n) {
        const char = text[i] as string;

        if (char === "/" && text[i + 1] === "*") {
            const start = i;
            i += 2;
            while (i < n && !(text[i] === "*" && text[i + 1] === "/")) i += 1;
            i = Math.min(n, i + 2);
            push("Skip a comment.", 5, { kind: "comment", start, end: i }, start, i, "comment");
            continue;
        }

        if (/\s/.test(char)) {
            const start = i;
            while (i < n && /\s/.test(text[i] as string)) i += 1;
            const token: CssToken = {
                type: "whitespace",
                value: text.slice(start, i),
                text: text.slice(start, i),
                start,
                end: i,
            };
            tokens.push(token);
            push(
                "Consume whitespace.",
                5,
                { kind: "whitespace", ...tokenMeta(token) },
                start,
                i,
                "whitespace",
            );
            continue;
        }

        if (char === '"' || char === "'") {
            const start = i;
            const quote = char;
            i += 1;
            let value = "";
            while (i < n && text[i] !== quote) {
                if (text[i] === "\\" && i + 1 < n) {
                    if (text[i + 1] === "\n") {
                        i += 2;
                    } else {
                        value += consumeEscape();
                    }
                } else {
                    value += text[i] as string;
                    i += 1;
                }
            }
            i = Math.min(n, i + 1);
            const token: CssToken = {
                type: "string",
                value,
                text: text.slice(start, i),
                start,
                end: i,
            };
            tokens.push(token);
            push(
                `Read the string ${JSON.stringify(value)}.`,
                3,
                { kind: "string", ...tokenMeta(token) },
                start,
                i,
                "string",
            );
            continue;
        }

        if (startsNumber(i)) {
            const start = i;
            if (text[i] === "+" || text[i] === "-") i += 1;
            while (i < n && /[0-9]/.test(text[i] as string)) i += 1;
            if (text[i] === ".") {
                i += 1;
                while (i < n && /[0-9]/.test(text[i] as string)) i += 1;
            }
            if (text[i] === "e" || text[i] === "E") {
                let look = i + 1;
                if (text[look] === "+" || text[look] === "-") look += 1;
                if (/[0-9]/.test(text[look] ?? "")) {
                    i = look;
                    while (i < n && /[0-9]/.test(text[i] as string)) i += 1;
                }
            }
            const numberText = text.slice(start, i);
            let type = "number";
            let unit: string | undefined;
            if (text[i] === "%") {
                i += 1;
                type = "percentage";
            } else if (isNameStart(text[i] ?? "") || text[i] === "-") {
                unit = consumeName();
                type = "dimension";
            }
            const token: CssToken = {
                type,
                value: numberText,
                unit,
                text: text.slice(start, i),
                start,
                end: i,
            };
            tokens.push(token);
            push(
                unit === undefined
                    ? `Read the ${type} ${numberText}.`
                    : `Read the dimension ${numberText}${unit}.`,
                1,
                { kind: type, ...tokenMeta(token) },
                start,
                i,
                type,
            );
            continue;
        }

        if (
            isNameStart(char) ||
            (char === "-" && (isNameStart(text[i + 1] ?? "") || text[i + 1] === "-")) ||
            (char === "\\" && text[i + 1] !== "\n" && i + 1 < n)
        ) {
            const start = i;
            const name = consumeName();
            if (text[i] === "(") {
                if (name.toLowerCase() === "url") {
                    i += 1;
                    while (i < n && /\s/.test(text[i] as string)) i += 1;
                    const valueStart = i;
                    while (i < n && text[i] !== ")") i += 1;
                    const value = text.slice(valueStart, i).trim();
                    i = Math.min(n, i + 1);
                    const token: CssToken = {
                        type: "url",
                        value,
                        text: text.slice(start, i),
                        start,
                        end: i,
                    };
                    tokens.push(token);
                    push(
                        `Read the url token url(${value}).`,
                        6,
                        { kind: "url", ...tokenMeta(token) },
                        start,
                        i,
                        "url",
                    );
                } else {
                    i += 1;
                    const token: CssToken = {
                        type: "function",
                        value: name,
                        text: text.slice(start, i),
                        start,
                        end: i,
                    };
                    tokens.push(token);
                    push(
                        `Read the function ${name}(.`,
                        6,
                        { kind: "function", ...tokenMeta(token) },
                        start,
                        i,
                        "function",
                    );
                }
            } else {
                const token: CssToken = {
                    type: "ident",
                    value: name,
                    text: text.slice(start, i),
                    start,
                    end: i,
                };
                tokens.push(token);
                push(
                    `Read the identifier "${name}".`,
                    6,
                    { kind: "ident", ...tokenMeta(token) },
                    start,
                    i,
                    "ident",
                );
            }
            continue;
        }

        if (char === "@" && (isNameStart(text[i + 1] ?? "") || text[i + 1] === "-")) {
            const start = i;
            i += 1;
            const name = consumeName();
            const token: CssToken = {
                type: "at-keyword",
                value: name,
                text: text.slice(start, i),
                start,
                end: i,
            };
            tokens.push(token);
            push(
                `Read the at-keyword @${name}.`,
                6,
                { kind: "at-keyword", ...tokenMeta(token) },
                start,
                i,
                "at-keyword",
            );
            continue;
        }

        if (char === "#" && isName(text[i + 1] ?? "")) {
            const start = i;
            i += 1;
            const name = consumeName();
            const token: CssToken = {
                type: "hash",
                value: name,
                text: text.slice(start, i),
                start,
                end: i,
            };
            tokens.push(token);
            push(
                `Read the hash #${name}.`,
                2,
                { kind: "hash", ...tokenMeta(token) },
                start,
                i,
                "hash",
            );
            continue;
        }

        const start = i;
        i += 1;
        const punctuation = "{}()[]:;,";
        const type = punctuation.includes(char) ? char : "delim";
        const token: CssToken = { type, value: char, text: char, start, end: i };
        tokens.push(token);
        push(
            type === "delim" ? `Read the delimiter "${char}".` : `Read the punctuation "${char}".`,
            4,
            { kind: type, ...tokenMeta(token) },
            start,
            i,
            type,
        );
    }

    push(
        `Tokenized ${text.length} character(s) into ${tokens.length} token(s).`,
        7,
        { tokens: tokens.map(tokenMeta) },
        -1,
        -1,
        `${tokens.length} tokens`,
    );

    for (const frame of frames) yield frame;
}

/** The CSS tokenizer module, registered with the engine. */
const module: AlgorithmModule = {
    id: "css-tokenizer",
    name: "CSS Tokenizer",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // At-rule, function, dimension, hash, string, and punctuation in one line.
    defaultInput: {
        text: '@media (min-width: 600px) { .card { color: #ff8800; content: "hi"; } }',
    },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character of the stylesheet",
        "if a digit or sign starts, read a number, then a unit or percent",
        "if # begins a name, emit a hash token",
        "if a quote starts, read a string with escapes",
        "otherwise emit the single character as a delimiter or punctuation",
        "skip comments and whitespace",
        "if a letter or dash starts, read an identifier, function, or at-keyword",
        "done: return the token list",
    ],
    education: {
        intuition:
            "CSS has no reserved words, so the tokenizer cannot decide what a name means from the text alone. It reads the longest valid name, number, or string, attaches any unit or percent to a number, and leaves punctuation as single-character tokens. The parser later groups these tokens into rules and declarations. Escapes are handled here so the rest of the pipeline can treat names as plain strings.",
        invariants: [
            "The scan position only moves forward and each character is consumed once.",
            "Every token's text is exactly the slice it was read from.",
            "Trivia (whitespace and comments) is skipped or emitted, never fed to the parser as a name.",
        ],
        correctness:
            "Each branch consumes the maximal prefix matching its production: a string runs to the matching quote, a number takes its digits and exponent, and a name takes every name character or escape. Since these prefixes are disjoint at their first character, the branches never overlap and the concatenation of all tokens reconstructs the input. Escapes are decoded exactly once, so identifiers compare equal to their unescaped spelling.",
        complexityRationale:
            "Every iteration advances the index by at least one character, and inner loops (names, numbers, strings) advance it further without ever moving back. The total work is therefore bounded by a constant times the input length, and the token list holds at most n tokens.",
        uses: [
            "CSS parsers, formatters, and minifiers",
            "Syntax highlighting and editor tooling",
            "CSS injection and sanitization checks",
        ],
        references: [
            "W3C, CSS Syntax Module Level 3 (2021), Sections 4 and 5",
            "Aho, Sethi & Ullman, Compilers: Principles, Techniques, and Tools, 2nd edition, Chapter 3 (lexical analysis)",
            "Mozilla Developer Network, CSS syntax reference",
        ],
        workedExample:
            'For ".card { color: red }" the tokens are the delimiter ".", the identifier "card", whitespace, the punctuation "{", whitespace, the identifier "color", the punctuation ":", whitespace, the identifier "red", whitespace, and the punctuation "}".',
    },
};

export default module;
