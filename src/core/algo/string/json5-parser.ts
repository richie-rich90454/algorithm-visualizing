/**
 * json5-parser.ts – JSON5 Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * JSON5 is a superset of JSON designed for hand-written configuration files.
 * It allows comments, single-quoted strings, unquoted identifier keys, trailing
 * commas, hexadecimal numbers, leading or trailing decimal points, and the
 * values Infinity and NaN. The parser is a small tokenizer followed by a
 * recursive-descent grammar: one function each for values, objects, and arrays.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters
 *   Space: O(n) for the token list and the parsed value
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source text and a compact view of the result share one text row.
 *   - The token or source range being read is YELLOW (comparing).
 *   - Parsed material is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every JSON document is also a valid JSON5 document.
 *   - The token stream is consumed exactly once, left to right.
 *   - A parse error produces a frame instead of throwing.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** A lexical token. */
interface Token {
    kind: "punct" | "string" | "number" | "identifier" | "eof";
    text: string;
    value: string | number;
    start: number;
    end: number;
}

/** A parsed JSON5 value. */
type Json5Value = null | boolean | number | string | Json5Value[] | { [key: string]: Json5Value };

/** Characters JSON5 treats as whitespace in addition to ASCII space. */
const EXTRA_SPACE = new Set(["\t", "\n", "\r", "\v", "\f", "\u00a0", "\ufeff", "\u2028", "\u2029"]);

/** Whether a character can start an identifier. */
function isIdentStart(char: string): boolean {
    return /[A-Za-z_$]/.test(char);
}

/** Whether a character can continue an identifier. */
function isIdentPart(char: string): boolean {
    return /[A-Za-z0-9_$]/.test(char);
}

/**
 * Build the character entities for the source and a result summary.
 *
 * @param source The JSON5 text.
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

/**
 * The JSON5 parser generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (
        typeof task.text === "string" ? task.text : "{a: 1, b: [2, 3,], c: 'x',} // note"
    ).slice(0, 400);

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

    push(`Parse the JSON5 document ${JSON.stringify(text)}.`, 0, { text }, -1, -1, "start");

    // ---- Tokenizer ------------------------------------------------------
    const tokens: Token[] = [];
    let i = 0;
    try {
        while (i < text.length) {
            const char = text[i] as string;

            if (/\s/.test(char) || EXTRA_SPACE.has(char)) {
                const start = i;
                while (
                    i < text.length &&
                    (/\s/.test(text[i] as string) || EXTRA_SPACE.has(text[i] as string))
                )
                    i += 1;
                push(
                    `Skip whitespace at ${start}.`,
                    1,
                    { kind: "space", start, end: i },
                    start,
                    i,
                    "space",
                );
                continue;
            }

            if (char === "/" && text[i + 1] === "/") {
                const start = i;
                while (i < text.length && text[i] !== "\n") i += 1;
                push(
                    `Skip the line comment at ${start}.`,
                    1,
                    { kind: "comment", start, end: i },
                    start,
                    i,
                    "comment",
                );
                continue;
            }

            if (char === "/" && text[i + 1] === "*") {
                const start = i;
                i += 2;
                while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i += 1;
                i = Math.min(text.length, i + 2);
                push(
                    `Skip the block comment at ${start}.`,
                    1,
                    { kind: "comment", start, end: i },
                    start,
                    i,
                    "comment",
                );
                continue;
            }

            if (char === '"' || char === "'") {
                const start = i;
                const quote = char;
                i += 1;
                let value = "";
                while (i < text.length && text[i] !== quote) {
                    const current = text[i] as string;
                    if (current === "\\") {
                        const escape = text[i + 1] ?? "";
                        i += 2;
                        const simple: Record<string, string> = {
                            b: "\b",
                            f: "\f",
                            n: "\n",
                            r: "\r",
                            t: "\t",
                            v: "\v",
                            "0": "\0",
                            "'": "'",
                            '"': '"',
                            "\\": "\\",
                            "/": "/",
                        };
                        if (escape === "x") {
                            value += String.fromCodePoint(
                                Number.parseInt(text.slice(i, i + 2), 16) || 0,
                            );
                            i += 2;
                        } else if (escape === "u") {
                            if (text[i] === "{") {
                                const close = text.indexOf("}", i);
                                const code = Number.parseInt(text.slice(i + 1, close), 16) || 0;
                                value += String.fromCodePoint(code);
                                i = close + 1;
                            } else {
                                value += String.fromCodePoint(
                                    Number.parseInt(text.slice(i, i + 4), 16) || 0,
                                );
                                i += 4;
                            }
                        } else if (escape === "\n") {
                            // Line continuation contributes nothing.
                        } else {
                            value += simple[escape] ?? escape;
                        }
                    } else {
                        value += current;
                        i += 1;
                    }
                }
                if (i >= text.length) throw new Error("unterminated string");
                i += 1;
                const token: Token = {
                    kind: "string",
                    text: text.slice(start, i),
                    value,
                    start,
                    end: i,
                };
                tokens.push(token);
                push(
                    `Read the string ${JSON.stringify(value)}.`,
                    2,
                    { kind: "string", value },
                    start,
                    i,
                    JSON.stringify(value),
                );
                continue;
            }

            if (/[0-9+\-.]/.test(char)) {
                const start = i;
                let sign = 1;
                if (text[i] === "+" || text[i] === "-") {
                    if (text[i] === "-") sign = -1;
                    i += 1;
                }
                let value: number;
                if (text.startsWith("Infinity", i)) {
                    i += 8;
                    value = sign * Infinity;
                } else if (text.startsWith("NaN", i)) {
                    i += 3;
                    value = NaN;
                } else if (text[i] === "0" && (text[i + 1] === "x" || text[i + 1] === "X")) {
                    i += 2;
                    const digitsStart = i;
                    while (i < text.length && /[0-9a-fA-F]/.test(text[i] as string)) i += 1;
                    value = sign * Number.parseInt(text.slice(digitsStart, i), 16);
                } else {
                    const digitsStart = i;
                    while (i < text.length && /[0-9]/.test(text[i] as string)) i += 1;
                    if (text[i] === ".") {
                        i += 1;
                        while (i < text.length && /[0-9]/.test(text[i] as string)) i += 1;
                    }
                    if (text[i] === "e" || text[i] === "E") {
                        i += 1;
                        if (text[i] === "+" || text[i] === "-") i += 1;
                        while (i < text.length && /[0-9]/.test(text[i] as string)) i += 1;
                    }
                    const body = text.slice(digitsStart, i);
                    value = sign * (body === "" ? 0 : Number(body));
                }
                const token: Token = {
                    kind: "number",
                    text: text.slice(start, i),
                    value,
                    start,
                    end: i,
                };
                tokens.push(token);
                push(
                    `Read the number ${String(value)}.`,
                    3,
                    { kind: "number", value },
                    start,
                    i,
                    String(value),
                );
                continue;
            }

            if (isIdentStart(char)) {
                const start = i;
                while (i < text.length && isIdentPart(text[i] as string)) i += 1;
                const word = text.slice(start, i);
                tokens.push({ kind: "identifier", text: word, value: word, start, end: i });
                push(
                    `Read the identifier "${word}".`,
                    4,
                    { kind: "identifier", value: word },
                    start,
                    i,
                    word,
                );
                continue;
            }

            const start = i;
            i += 1;
            tokens.push({ kind: "punct", text: char, value: char, start, end: i });
            push(
                `Read the punctuation "${char}".`,
                4,
                { kind: "punct", value: char },
                start,
                i,
                char,
            );
        }
    } catch (error) {
        push(`Tokenization failed: ${(error as Error).message}`, 4, { ok: false }, -1, -1, "error");
        for (const frame of frames) yield frame;
        return;
    }

    tokens.push({ kind: "eof", text: "", value: "", start: text.length, end: text.length });

    // ---- Recursive-descent parser --------------------------------------
    let index = 0;
    const peek = (): Token =>
        tokens[index] ?? { kind: "eof", text: "", value: "", start: text.length, end: text.length };
    const next = (): Token => {
        const token = peek();
        index += 1;
        return token;
    };
    const fail = (message: string): never => {
        throw new Error(message);
    };
    const summary = (value: Json5Value): string => {
        const rendered = JSON.stringify(value) ?? String(value);
        return rendered.length > 60 ? `${rendered.slice(0, 57)}...` : rendered;
    };

    const parseValue = (depth: number): Json5Value => {
        const token = peek();
        if (token.kind === "punct" && token.text === "{") return parseObject(depth);
        if (token.kind === "punct" && token.text === "[") return parseArray(depth);
        if (token.kind === "string") {
            next();
            push(
                `Use the string ${JSON.stringify(token.value)} as a value.`,
                5,
                { kind: "value", value: token.value, depth },
                token.start,
                token.end,
                summary(token.value as string),
            );
            return token.value as string;
        }
        if (token.kind === "number") {
            next();
            push(
                `Use the number ${String(token.value)} as a value.`,
                5,
                { kind: "value", value: token.value, depth },
                token.start,
                token.end,
                String(token.value),
            );
            return token.value as number;
        }
        if (token.kind === "identifier") {
            next();
            if (token.text === "true" || token.text === "false") {
                const value = token.text === "true";
                push(
                    `Use the boolean ${value}.`,
                    5,
                    { kind: "value", value, depth },
                    token.start,
                    token.end,
                    String(value),
                );
                return value;
            }
            if (token.text === "null") {
                push(
                    "Use the null value.",
                    5,
                    { kind: "value", value: "null", depth },
                    token.start,
                    token.end,
                    "null",
                );
                return null;
            }
            if (token.text === "Infinity" || token.text === "NaN") {
                const value = token.text === "Infinity" ? Infinity : NaN;
                push(
                    `Use the special number ${token.text}.`,
                    5,
                    { kind: "value", value: token.text, depth },
                    token.start,
                    token.end,
                    token.text,
                );
                return value;
            }
            return fail(`unexpected identifier "${token.text}"`);
        }
        return fail(`unexpected token "${token.text}"`);
    };

    const parseObject = (depth: number): { [key: string]: Json5Value } => {
        const open = next();
        push(
            "Open an object and read its members.",
            6,
            { kind: "object", depth, keys: 0 },
            open.start,
            open.end,
            "{",
        );
        const object: { [key: string]: Json5Value } = Object.create(null);
        let keys = 0;
        while (!(peek().kind === "punct" && peek().text === "}")) {
            const keyToken = peek();
            if (keyToken.kind !== "identifier" && keyToken.kind !== "string") {
                fail(`expected an object key, found "${keyToken.text}"`);
            }
            next();
            const key = String(keyToken.value);
            push(
                `Read the object key "${key}".`,
                6,
                { kind: "key", key, depth },
                keyToken.start,
                keyToken.end,
                `${key}:`,
            );

            const colon = peek();
            if (!(colon.kind === "punct" && colon.text === ":")) fail("expected ':' after the key");
            next();

            object[key] = parseValue(depth + 1);
            keys += 1;
            push(
                `Stored "${key}".`,
                6,
                { kind: "member", key, depth, keys },
                keyToken.start,
                keyToken.end,
                summary(object),
            );

            if (peek().kind === "punct" && peek().text === ",") {
                const comma = next();
                push(
                    "A comma allows another member.",
                    8,
                    { kind: "comma", depth, keys },
                    comma.start,
                    comma.end,
                    ",",
                );
            } else if (!(peek().kind === "punct" && peek().text === "}")) {
                fail("expected ',' or '}' after a member");
            }
        }
        const close = next();
        push(
            `Close the object with ${keys} member(s).`,
            6,
            { kind: "object-end", depth, keys },
            close.start,
            close.end,
            summary(object),
        );
        return object;
    };

    const parseArray = (depth: number): Json5Value[] => {
        const open = next();
        push(
            "Open an array and read its elements.",
            7,
            { kind: "array", depth, items: 0 },
            open.start,
            open.end,
            "[",
        );
        const array: Json5Value[] = [];
        while (!(peek().kind === "punct" && peek().text === "]")) {
            array.push(parseValue(depth + 1));
            push(
                `Stored element ${array.length}.`,
                7,
                { kind: "element", depth, items: array.length },
                open.start,
                open.end,
                summary(array),
            );
            if (peek().kind === "punct" && peek().text === ",") {
                const comma = next();
                push(
                    "A comma allows another element.",
                    8,
                    { kind: "comma", depth, items: array.length },
                    comma.start,
                    comma.end,
                    ",",
                );
            } else if (!(peek().kind === "punct" && peek().text === "]")) {
                fail("expected ',' or ']' after an element");
            }
        }
        const close = next();
        push(
            `Close the array with ${array.length} element(s).`,
            7,
            { kind: "array-end", depth, items: array.length },
            close.start,
            close.end,
            summary(array),
        );
        return array;
    };

    let value: Json5Value = null;
    let ok = true;
    try {
        value = parseValue(0);
        if (peek().kind !== "eof") fail(`unexpected trailing token "${peek().text}"`);
        push(
            "The whole document was consumed.",
            9,
            { ok: true },
            text.length,
            text.length,
            summary(value),
        );
    } catch (error) {
        ok = false;
        const token = peek();
        push(
            `Parse error: ${(error as Error).message}`,
            9,
            { ok: false },
            token.start,
            token.end,
            "error",
        );
    }

    push(
        ok ? `Parsed value: ${summary(value)}.` : "The document could not be parsed.",
        9,
        { ok, value: ok ? summary(value) : "error" },
        -1,
        -1,
        ok ? summary(value) : "error",
    );

    for (const frame of frames) yield frame;
}

/** The JSON5 parser module, registered with the engine. */
const module: AlgorithmModule = {
    id: "json5-parser",
    name: "JSON5 Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // A comment, single quotes, an array, and trailing commas in one short line.
    defaultInput: { text: "{a: 1, b: [2, 3,], c: 'x',} // note" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character of the document",
        "skip whitespace and comments",
        "if a quote starts, read the string and its escapes",
        "if a digit or sign starts, read the number, hex, or special value",
        "if a letter or symbol starts, read an identifier or punctuation",
        "parse a value: object, array, string, number, boolean, or null",
        "for an object, read a key, a colon, and a value",
        "for an array, read a value and an optional comma",
        "a comma before a closing bracket is allowed",
        "done: return the parsed value or an error",
    ],
    education: {
        intuition:
            "JSON5 keeps JSON's data model but relaxes the syntax so a human can write and comment configuration by hand. The parser first chops the text into tokens, skipping whitespace and comments, then reads the tokens with a recursive-descent grammar: a value is an object, an array, a string, a number, a boolean, or null, and objects and arrays recurse back into values.",
        invariants: [
            "The token index only moves forward and never re-reads a token.",
            "Every recursive call consumes a complete value before returning.",
            "Trailing commas are accepted only immediately before a closing bracket.",
        ],
        correctness:
            "Each parse function matches exactly one production of the JSON5 grammar and recurses on the same grammar for nested values, so by structural induction it returns the value denoted by the tokens it consumed. The tokenizer preserves string values through escapes and distinguishes identifiers, numbers, and punctuation, so the parser sees the same structure a JSON parser would after the JSON5-only syntax is removed. Any leftover token is rejected as trailing input.",
        complexityRationale:
            "The tokenizer advances one character per step, and the parser advances one token per step, with each token consumed once. Nested containers only add constant work per element, so total time is linear. The token list, the parsed value, and the rendered text are all linear in the input size.",
        uses: [
            "Configuration files with comments and trailing commas",
            "Human-edited data fixtures",
            "Reading JavaScript-style literals without evaluating code",
        ],
        references: [
            "JSON5 specification, https://spec.json5.org",
            "Crockford, D. (2006). The application/json Media Type for JavaScript Object Notation (JSON). RFC 4627",
            "Aho, Sethi & Ullman, Compilers: Principles, Techniques, and Tools, 2nd edition, Chapter 4 (syntax analysis)",
        ],
        workedExample:
            "For {a: 1, b: [2, 3,], c: 'x',} the tokenizer skips the comment, the parser reads three members, and the trailing commas before } and ] are accepted, producing {a: 1, b: [2, 3], c: \"x\"}.",
    },
};

export default module;
