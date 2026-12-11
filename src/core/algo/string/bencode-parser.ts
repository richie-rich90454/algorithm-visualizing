/**
 * bencode-parser.ts - Recursive-descent decoder for the bencode format.
 *
 * Bencode is the compact serialization used by BitTorrent: byte strings are
 * `<length>:<bytes>`, integers are `i<digits>e`, lists are `l...e`, and
 * dictionaries are `d<key><value>...e` with byte-string keys. The parser walks
 * the text left to right, recursing into containers and returning the decoded
 * value.
 *
 *   Time:  O(n) for n characters
 *   Space: O(d) for the nesting depth d
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type BValue = number | string | BValue[] | { [key: string]: BValue };

const MAX_DEPTH = 32;
const MAX_EVENTS = 128;

interface Event {
    pos: number;
    codeLine: number;
    description: string;
    depth: number;
}

interface Outcome {
    events: Event[];
    value: BValue | undefined;
    errorAt: number;
    tokens: number;
}

/**
 * Decode bencode text, recording one event per interesting step.
 *
 * @param text The bencode document.
 * @returns The decoded value (if any), the events, and the first error offset.
 */
function parse(text: string): Outcome {
    const events: Event[] = [];
    let pos = 0;
    let tokens = 0;
    let errorAt = -1;

    const record = (codeLine: number, description: string, depth: number): void => {
        if (events.length < MAX_EVENTS) events.push({ pos, codeLine, description, depth });
    };
    const fail = (message: string, depth: number): undefined => {
        if (errorAt < 0) errorAt = pos;
        record(7, message, depth);
        return undefined;
    };

    const parseString = (depth: number): string | undefined => {
        record(2, `Read a byte string starting at position ${pos}.`, depth);
        const start = pos;
        while (pos < text.length && (text[pos] as string) >= "0" && (text[pos] as string) <= "9") {
            pos += 1;
        }
        if (pos === start || text[pos] !== ":") {
            pos = start;
            return fail("A byte string must be written as <length>:<bytes>.", depth);
        }
        const length = Number(text.slice(start, pos));
        pos += 1;
        if (!Number.isSafeInteger(length) || pos + length > text.length) {
            return fail("The declared string length runs past the end of the input.", depth);
        }
        const value = text.slice(pos, pos + length);
        pos += length;
        tokens += 1;
        return value;
    };

    const parseInteger = (depth: number): number | undefined => {
        record(3, `Read an integer starting at position ${pos}.`, depth);
        const start = pos;
        pos += 1;
        let sign = 1;
        if (text[pos] === "-") {
            sign = -1;
            pos += 1;
        }
        const digits = pos;
        while (pos < text.length && (text[pos] as string) >= "0" && (text[pos] as string) <= "9") {
            pos += 1;
        }
        if (pos === digits || text[pos] !== "e") {
            pos = start;
            return fail("An integer must be written as i<digits>e.", depth);
        }
        const value = sign * Number(text.slice(digits, pos));
        pos += 1;
        tokens += 1;
        return value;
    };

    const parseList = (depth: number): BValue[] | undefined => {
        record(4, `Open a list at position ${pos}.`, depth);
        pos += 1;
        const out: BValue[] = [];
        for (;;) {
            if (pos >= text.length) return fail("The list is missing its closing e.", depth);
            if (text[pos] === "e") {
                record(6, `Close the list at position ${pos}.`, depth);
                pos += 1;
                tokens += 1;
                return out;
            }
            const item = parseValue(depth + 1);
            if (item === undefined) return undefined;
            out.push(item);
        }
    };

    const parseDict = (depth: number): { [key: string]: BValue } | undefined => {
        record(5, `Open a dictionary at position ${pos}.`, depth);
        pos += 1;
        const out: { [key: string]: BValue } = {};
        for (;;) {
            if (pos >= text.length) return fail("The dictionary is missing its closing e.", depth);
            if (text[pos] === "e") {
                record(6, `Close the dictionary at position ${pos}.`, depth);
                pos += 1;
                tokens += 1;
                return out;
            }
            const ch = text[pos] as string;
            if (!(ch >= "0" && ch <= "9")) {
                return fail("Dictionary keys must be byte strings.", depth);
            }
            const key = parseString(depth + 1);
            if (key === undefined) return undefined;
            const value = parseValue(depth + 1);
            if (value === undefined) return undefined;
            Object.defineProperty(out, key, {
                value,
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }
    };

    const parseValue = (depth: number): BValue | undefined => {
        if (pos >= text.length) return fail("Unexpected end of input where a value was expected.", depth);
        if (depth > MAX_DEPTH) return fail("Nesting is deeper than the supported limit.", depth);
        const ch = text[pos] as string;
        record(1, `Dispatch on "${ch}" at position ${pos}.`, depth);
        if (ch >= "0" && ch <= "9") return parseString(depth);
        if (ch === "i") return parseInteger(depth);
        if (ch === "l") return parseList(depth);
        if (ch === "d") return parseDict(depth);
        return fail(`Unexpected character "${ch}" at position ${pos}.`, depth);
    };

    record(0, "Start at position 0 with an empty stack.", 0);
    const value = parseValue(0);
    if (value !== undefined && pos !== text.length) {
        if (errorAt < 0) errorAt = pos;
        record(7, `Trailing data at position ${pos} of ${text.length}.`, 0);
    }
    record(
        7,
        errorAt < 0 ? `Done: decoded ${tokens} value(s).` : `Done with an error at position ${errorAt}.`,
        0,
    );
    return { events, value, errorAt, tokens };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text, "bencode").map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw = typeof task.text === "string" ? task.text : "d3:agei30e4:tagsl1:a1:bee";
    const text = raw.slice(0, 400);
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

    yield frame(new Map(), `Decode bencode text of length ${text.length}.`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.pos; i += 1) states.set(i, "sorted");
        if (event.pos < text.length) states.set(event.pos, "comparing");
        if (outcome.errorAt >= 0) states.set(outcome.errorAt, "error");
        yield frame(states, event.description, event.codeLine, {
            pos: event.pos,
            depth: event.depth,
        });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) {
        done.set(i, outcome.errorAt >= 0 && i === outcome.errorAt ? "error" : "sorted");
    }
    yield frame(
        done,
        outcome.errorAt < 0 ? "The bencode document was decoded." : "The bencode document was rejected.",
        7,
        {
            value: (outcome.value ?? null) as MetaValue,
            errorAt: outcome.errorAt,
            result: outcome.errorAt < 0 ? "accepted" : "rejected",
        },
    );
}

const module: AlgorithmModule = {
    id: "bencode-parser",
    name: "Bencode Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { text: "d3:agei30e4:tagsl1:a1:bee" },
    visualType: "text",
    run,
    pseudocode: [
        "start at position 0 with an empty stack",
        "dispatch on the token at the cursor",
        "digit: read <length>:<bytes> as a string",
        "i: read an integer up to the e terminator",
        "l: open a list and parse items until e",
        "d: open a dictionary and parse key/value pairs until e",
        "e: close the innermost container",
        "done: report the decoded value or the error position",
    ],
    education: {
        intuition:
            "Bencode keeps every token self-describing. A leading digit announces a byte string and its length, so the bytes never need escaping. The letters i, l, and d announce an integer, a list, or a dictionary, and every container ends with e. A parser therefore only has to look at one character to know what comes next, then recurse.",
        invariants: [
            "The cursor only moves forward, so each character is consumed exactly once.",
            "Every value returned to a container starts exactly where that container expects it.",
            "A container is returned only after its matching e has been consumed.",
        ],
        correctness:
            "Each production consumes a prefix that matches its grammar rule and leaves the cursor on the first unconsumed character. Strings consume their declared length, integers stop at e, and containers recurse until their own e. Induction on the nesting depth shows the returned value is exactly the encoded document, and the position check at the top level rejects trailing data.",
        complexityRationale:
            "Every character belongs to exactly one token, and each token is scanned a constant number of times, so the work is linear in the input length. The recursion stack grows with the nesting depth and the decoded value stores one entry per token.",
        uses: [
            "Decoding .torrent metainfo files",
            "Parsing tracker responses in the BitTorrent protocol",
            "A compact format for fixtures in tests of binary protocols",
        ],
        references: [
            "Bram Cohen, The BitTorrent Protocol Specification, bencode section",
            "BEP 3: The BitTorrent Protocol Specification, BitTorrent.org",
        ],
        workedExample:
            'For "d3:agei30e4:tagsl1:a1:bee" the leading d opens a dictionary, 3:age gives the key "age", i30e gives 30, 4:tags gives "tags", l1:a1:be gives ["a", "b"], and the final e closes the dictionary: {"age": 30, "tags": ["a", "b"]}.',
    },
};

export default module;
