/**
 * json-parser.ts - JSON Recursive Descent Parser.
 *
 * A JSON document is a tree of values: objects, arrays, strings, numbers,
 * booleans, and null. A recursive descent parser reads it left to right with
 * one function per value kind. Each function consumes exactly the characters
 * of its construct and returns the decoded value, so the call stack mirrors
 * the nesting of the document.
 *
 *   Time:  O(n) for n characters
 *   Space: O(d) for the nesting depth d
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const MAX_DEPTH = 48;
const MAX_EVENTS = 96;

interface Event {
    pos: number;
    codeLine: number;
    description: string;
    depth: number;
}

interface ParseOutcome {
    events: Event[];
    value: MetaValue | undefined;
    errorAt: number;
    tokens: number;
}

/** Decode a JSON string body starting after the opening quote. */
function decodeString(text: string, start: number): { value: string; next: number } | null {
    let out = "";
    let i = start;
    while (i < text.length) {
        const ch = text[i] as string;
        if (ch === '"') {
            return { value: out, next: i + 1 };
        }
        if (ch === "\\") {
            const esc = text[i + 1];
            if (esc === undefined) return null;
            if (esc === '"' || esc === "\\" || esc === "/") out += esc;
            else if (esc === "b") out += "\b";
            else if (esc === "f") out += "\f";
            else if (esc === "n") out += "\n";
            else if (esc === "r") out += "\r";
            else if (esc === "t") out += "\t";
            else if (esc === "u") {
                const hex = text.slice(i + 2, i + 6);
                if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
                out += String.fromCharCode(parseInt(hex, 16));
                i += 4;
            } else {
                return null;
            }
            i += 2;
            continue;
        }
        if (ch.charCodeAt(0) < 0x20) return null;
        out += ch;
        i += 1;
    }
    return null;
}

/** Parse a number with the exact JSON grammar, returning null when invalid. */
function decodeNumber(text: string, start: number): { value: number; next: number } | null {
    let i = start;
    if (text[i] === "-") i += 1;
    if (text[i] === "0") {
        i += 1;
    } else if (text[i] !== undefined && text[i]! >= "1" && text[i]! <= "9") {
        while (text[i] !== undefined && text[i]! >= "0" && text[i]! <= "9") i += 1;
    } else {
        return null;
    }
    if (text[i] === ".") {
        i += 1;
        const digits = i;
        while (text[i] !== undefined && text[i]! >= "0" && text[i]! <= "9") i += 1;
        if (i === digits) return null;
    }
    if (text[i] === "e" || text[i] === "E") {
        i += 1;
        if (text[i] === "+" || text[i] === "-") i += 1;
        const digits = i;
        while (text[i] !== undefined && text[i]! >= "0" && text[i]! <= "9") i += 1;
        if (i === digits) return null;
    }
    return { value: Number(text.slice(start, i)), next: i };
}

function parse(text: string): ParseOutcome {
    const events: Event[] = [];
    let pos = 0;
    let tokens = 0;
    let errorAt = -1;

    const record = (codeLine: number, description: string, depth: number): void => {
        if (events.length < MAX_EVENTS) {
            events.push({ pos, codeLine, description, depth });
        }
    };
    const skipSpace = (): void => {
        while (pos < text.length && " \t\n\r".includes(text[pos] as string)) pos += 1;
    };
    const fail = (message: string, depth: number): undefined => {
        if (errorAt < 0) errorAt = pos;
        record(1, message, depth);
        return undefined;
    };

    const parseValue = (depth: number): MetaValue | undefined => {
        skipSpace();
        if (pos >= text.length) return fail("Unexpected end of input where a value was expected.", depth);
        if (depth > MAX_DEPTH) return fail("Nesting is deeper than the supported limit.", depth);
        const ch = text[pos] as string;
        record(1, `Dispatch on "${ch}" at position ${pos}.`, depth);
        if (ch === "{") return parseObject(depth);
        if (ch === "[") return parseArray(depth);
        if (ch === '"') return parseString(depth);
        if (ch === "-" || (ch >= "0" && ch <= "9")) return parseNumber(depth);
        if (ch === "t" || ch === "f" || ch === "n") return parseLiteral(depth);
        return fail(`Unexpected character "${ch}" at position ${pos}.`, depth);
    };

    const parseString = (depth: number): string | undefined => {
        record(4, `String opens at position ${pos}.`, depth);
        const decoded = decodeString(text, pos + 1);
        if (decoded === null) return fail("Malformed string or escape sequence.", depth);
        pos = decoded.next;
        tokens += 1;
        return decoded.value;
    };

    const parseNumber = (depth: number): number | undefined => {
        record(5, `Number starts at position ${pos}.`, depth);
        const decoded = decodeNumber(text, pos);
        if (decoded === null) return fail("Malformed number.", depth);
        pos = decoded.next;
        tokens += 1;
        return decoded.value;
    };

    const parseLiteral = (depth: number): MetaValue | undefined => {
        record(6, `Literal starts at position ${pos}.`, depth);
        for (const [word, value] of [
            ["true", true],
            ["false", false],
            ["null", null],
        ] as Array<[string, MetaValue]>) {
            if (text.startsWith(word, pos)) {
                pos += word.length;
                tokens += 1;
                return value;
            }
        }
        return fail("Unknown literal; expected true, false, or null.", depth);
    };

    const parseArray = (depth: number): MetaValue[] | undefined => {
        record(3, `Array opens at position ${pos}.`, depth);
        pos += 1;
        const out: MetaValue[] = [];
        skipSpace();
        if (text[pos] === "]") {
            pos += 1;
            return out;
        }
        for (;;) {
            const item = parseValue(depth + 1);
            if (item === undefined) return undefined;
            out.push(item);
            skipSpace();
            if (text[pos] === ",") {
                pos += 1;
                continue;
            }
            if (text[pos] === "]") {
                pos += 1;
                return out;
            }
            return fail("Expected ',' or ']' in array.", depth);
        }
    };

    const parseObject = (depth: number): { [key: string]: MetaValue } | undefined => {
        record(2, `Object opens at position ${pos}.`, depth);
        pos += 1;
        const out: { [key: string]: MetaValue } = Object.create(null) as {
            [key: string]: MetaValue;
        };
        skipSpace();
        if (text[pos] === "}") {
            pos += 1;
            return out;
        }
        for (;;) {
            skipSpace();
            if (text[pos] !== '"') return fail("Expected a quoted object key.", depth);
            const key = parseString(depth + 1);
            if (key === undefined) return undefined;
            skipSpace();
            if (text[pos] !== ":") return fail("Expected ':' after object key.", depth);
            pos += 1;
            const value = parseValue(depth + 1);
            if (value === undefined) return undefined;
            Object.defineProperty(out, key, {
                value,
                enumerable: true,
                configurable: true,
                writable: true,
            });
            skipSpace();
            if (text[pos] === ",") {
                pos += 1;
                continue;
            }
            if (text[pos] === "}") {
                pos += 1;
                return out;
            }
            return fail("Expected ',' or '}' in object.", depth);
        }
    };

    record(0, "Skip leading whitespace and start at position 0.", 0);
    const value = parseValue(0);
    skipSpace();
    record(7, `End-of-input check at position ${pos} of ${text.length}.`, 0);
    if (value !== undefined && pos !== text.length) {
        errorAt = pos;
    }
    record(
        8,
        errorAt < 0
            ? `Done: parsed ${tokens} value${tokens === 1 ? "" : "s"}.`
            : `Done with an error at position ${errorAt}.`,
        0,
    );
    return { events, value, errorAt, tokens };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : '{"name":"ada","langs":["ts",2,true],"ok":null}';
    const outcome = parse(text);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { tokens: outcome.tokens, valid: outcome.errorAt < 0, ...meta },
    });

    yield frame(new Map(), `Parse JSON text of length ${text.length}.`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.pos; i += 1) states.set(i, "sorted");
        if (event.pos < text.length) states.set(event.pos, "comparing");
        yield frame(states, event.description, event.codeLine, {
            pos: event.pos,
            depth: event.depth,
        });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) done.set(i, "sorted");
    yield frame(done, outcome.errorAt < 0 ? "JSON value accepted." : "JSON input rejected.", 8, {
        result: outcome.value ?? null,
        errorAt: outcome.errorAt,
    });
}

const module: AlgorithmModule = {
    id: "json-parser",
    name: "JSON Recursive Descent Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { text: '{"name":"ada","langs":["ts",2,true],"ok":null}' },
    visualType: "text",
    run,
    pseudocode: [
        "pos ← 0; skip whitespace",
        "peek the current character and dispatch to a value parser",
        "object: consume '{', parse key ':' value pairs separated by ',', consume '}'",
        "array: consume '[', parse values separated by ',', consume ']'",
        "string: consume '\"', decode escapes, consume the closing quote",
        "number: optional '-', integer part, optional fraction, optional exponent",
        "literal: match true, false, or null",
        "after the top-level value, skip whitespace and require the end of input",
        "done: report the parsed value and any error position",
    ],
    education: {
        intuition:
            "JSON text describes a value with a tiny grammar: an object is braces around comma-separated key/value pairs, an array is brackets around comma-separated values, and the leaves are strings, numbers, booleans, and null. A recursive descent parser mirrors that grammar directly: one function per construct, each consuming its own characters and calling the next function for nested values.",
        invariants: [
            "Every parser function leaves pos just past the characters it consumed.",
            "The call stack depth equals the nesting depth of the value being read.",
            "A failed parse records the first error position and never advances past it.",
        ],
        correctness:
            "The functions implement the JSON grammar productions one for one, so a successful call returns exactly the value described by the consumed prefix. The top-level check then requires the whole input to be consumed, which rejects trailing garbage. Because each construct is recognized by its leading character, the dispatch is unambiguous, and every escape or number form is validated against the exact allowed shape.",
        complexityRationale:
            "Each character is inspected a constant number of times: strings and numbers scan their own span once, and structural characters are consumed as they are matched. The total work is O(n). The only growing storage is the recursion stack and the partially built values, both bounded by the nesting depth, giving O(d) auxiliary space.",
        uses: [
            "Reading configuration files and API payloads",
            "Streaming large documents with a hand-written parser",
            "Teaching the link between a grammar and its parser",
        ],
        references: [
            "Crockford, RFC 8259: The JavaScript Object Notation (JSON) Data Interchange Format, 2017",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 4",
        ],
        workedExample:
            'For {"a":[1,true]}, the object parser consumes "{", reads the key "a", sees ":", calls the array parser, which reads 1 and true separated by a comma, then closes both constructs. The result is the object {a: [1, true]}.',
    },
};

export default module;
