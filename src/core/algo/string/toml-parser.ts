/**
 * toml-parser.ts - A small TOML document parser.
 *
 * TOML is a line-oriented configuration format with typed values, arrays, and
 * bracketed table headers. Unlike INI, a table header switches the target
 * object for every following key, so the parsed document is a nested tree
 * rather than a flat list of pairs.
 *
 *   Time:  O(n) for n characters
 *   Space: O(d) for the nesting depth d
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Event {
    pos: number;
    codeLine: number;
    description: string;
}

type TomlTable = { [key: string]: MetaValue };

interface TomlOutcome {
    events: Event[];
    result: TomlTable;
    errorAt: number;
    pairs: number;
}

const MAX_EVENTS = 240;
const DEFAULT_TEXT = 'title = "demo"\nnums = [1, 2, 3]\n[server]\nport = 8080\nenabled = true';

function parseToml(text: string): TomlOutcome {
    const events: Event[] = [];
    const result: TomlTable = {};
    let current = result;
    let pos = 0;
    let errorAt = -1;
    let pairs = 0;

    const record = (codeLine: number, description: string): void => {
        if (events.length < MAX_EVENTS) events.push({ pos, codeLine, description });
    };
    const fail = (message: string): void => {
        if (errorAt < 0) errorAt = pos;
        record(8, message);
    };
    const skipSpace = (): void => {
        let moved = false;
        while (pos < text.length) {
            const ch = text[pos];
            if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
                pos += 1;
                moved = true;
                continue;
            }
            if (ch === "#") {
                moved = true;
                while (pos < text.length && text[pos] !== "\n") pos += 1;
                continue;
            }
            break;
        }
        if (moved) record(1, "Skip whitespace and comments.");
    };
    const parseString = (): string | null => {
        pos += 1;
        let out = "";
        while (pos < text.length) {
            const ch = text[pos] as string;
            if (ch === '"') {
                pos += 1;
                return out;
            }
            if (ch === "\\") {
                const esc = text[pos + 1];
                if (esc === "n") out += "\n";
                else if (esc === "t") out += "\t";
                else if (esc === "\\") out += "\\";
                else if (esc === '"') out += '"';
                else return null;
                pos += 2;
                continue;
            }
            out += ch;
            pos += 1;
        }
        return null;
    };
    const parseArray = (depth: number): MetaValue[] | undefined => {
        pos += 1;
        const out: MetaValue[] = [];
        for (;;) {
            while (pos < text.length && " \t\n\r".includes(text[pos] as string)) pos += 1;
            if (text[pos] === "]") {
                pos += 1;
                return out;
            }
            const item = parseValue(depth + 1);
            if (item === undefined) return undefined;
            out.push(item);
            while (pos < text.length && " \t\n\r".includes(text[pos] as string)) pos += 1;
            if (text[pos] === ",") {
                pos += 1;
                continue;
            }
            if (text[pos] === "]") {
                pos += 1;
                return out;
            }
            return undefined;
        }
    };
    const parseValue = (depth: number): MetaValue | undefined => {
        if (depth > 8 || pos >= text.length) return undefined;
        const ch = text[pos];
        if (ch === '"') return parseString() ?? undefined;
        if (ch === "[") return parseArray(depth);
        const rest = text.slice(pos);
        if (rest.startsWith("true")) {
            pos += 4;
            return true;
        }
        if (rest.startsWith("false")) {
            pos += 5;
            return false;
        }
        const number = /^[+-]?\d+(?:\.\d+)?/.exec(rest);
        if (number) {
            pos += number[0].length;
            return Number(number[0]);
        }
        return undefined;
    };
    const ensureTable = (table: TomlTable, name: string): TomlTable => {
        const existing = table[name];
        if (existing && typeof existing === "object" && !Array.isArray(existing)) {
            return existing as TomlTable;
        }
        const next: TomlTable = {};
        table[name] = next;
        return next;
    };

    record(0, "Start with an empty table.");
    while (pos < text.length) {
        skipSpace();
        if (pos >= text.length) break;
        if (text[pos] === "[") {
            pos += 1;
            const start = pos;
            while (pos < text.length && text[pos] !== "]") pos += 1;
            const name = text.slice(start, pos).trim();
            if (pos < text.length) pos += 1;
            record(2, `Switch to table [${name}].`);
            current = result;
            for (const part of name.split(".")) {
                if (part.length > 0) current = ensureTable(current, part);
            }
        } else {
            const start = pos;
            while (pos < text.length && text[pos] !== "=" && text[pos] !== "\n") pos += 1;
            const key = text.slice(start, pos).trim();
            record(3, `Read key "${key}".`);
            if (text[pos] !== "=") {
                fail("Expected '=' after a key.");
                break;
            }
            pos += 1;
            while (pos < text.length && (text[pos] === " " || text[pos] === "\t")) pos += 1;
            record(4, `Consume '=' and skip spaces before the value of "${key}".`);
            const value = parseValue(0);
            if (value === undefined) {
                fail(`Could not parse the value of "${key}".`);
                break;
            }
            record(5, `Parse the value of "${key}".`);
            current[key] = value;
            pairs += 1;
            record(6, `Store ${key} in the current table.`);
        }
        record(7, "Move to the next line.");
    }
    record(
        8,
        errorAt < 0 ? `Done: parsed ${pairs} pair(s).` : `Stopped at an error near position ${errorAt}.`,
    );
    return { events, result, errorAt, pairs };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : DEFAULT_TEXT;
    const outcome = parseToml(text);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text, "toml").map((entity) => {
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
            meta: { pairs: outcome.pairs, valid: outcome.errorAt < 0, ...meta },
        };
    };

    yield frame(new Map(), `Parse TOML text of length ${text.length}.`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.pos; i += 1) states.set(i, "sorted");
        if (event.pos < text.length) states.set(event.pos, event.codeLine === 8 ? "error" : "comparing");
        yield frame(states, event.description, event.codeLine, { pos: event.pos });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) done.set(i, outcome.errorAt < 0 ? "sorted" : "idle");
    if (outcome.errorAt >= 0) done.set(outcome.errorAt, "error");
    yield frame(
        done,
        outcome.errorAt < 0 ? `TOML document accepted with ${outcome.pairs} pair(s).` : "TOML document rejected.",
        8,
        { result: outcome.result, errorAt: outcome.errorAt },
    );
}

const module: AlgorithmModule = {
    id: "toml-parser",
    name: "TOML Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "pos ← 0; result ← an empty table; current ← result",
        "skip spaces, tabs, newlines, and # comments",
        "if the next character is '[': read a table name and make it current",
        "otherwise read a key up to '='",
        "consume '=' and skip whitespace",
        "parse the value: string, integer, boolean, or array",
        "store the pair in the current table",
        "repeat until the end of the input",
        "done: return the nested table or the first error position",
    ],
    education: {
        intuition:
            "TOML reads like a flat list of key/value lines, but two features make it a tree: bracketed headers such as [server] redirect every following pair into a nested table, and values carry types (strings, integers, booleans, arrays) instead of always being text. The parser walks the document once, keeping a pointer to the table that new pairs should land in.",
        invariants: [
            "current always points at the table that receives the next key/value pair.",
            "Every consumed character has been classified before pos advances past it.",
            "A value is only stored after it parses completely, so the result never holds a partial value.",
        ],
        correctness:
            "Each loop iteration either enters a table header, which only changes the current pointer, or parses one key, an equals sign, and one value. The value parser mirrors the value grammar recursively, so an array of scalars is consumed exactly. Because every stored pair is attached to current and current is updated only by a header, the final object has exactly the nesting the document describes. On a malformed token the parser records the first error position and stops without throwing.",
        complexityRationale:
            "Every character is inspected a constant number of times: whitespace and comments are skipped forward, keys scan to '=', and values scan their own span. The total work is O(n). The only growing storage is the output tree plus the recursion stack for nested arrays, both bounded by the input, giving O(d) auxiliary depth.",
        uses: [
            "Reading project and package configuration files",
            "Loading structured settings into typed application objects",
            "Teaching line-oriented parsing with typed values and nested tables",
        ],
        references: [
            "TOML specification v1.0.0, toml-lang.org",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 4",
        ],
        workedExample:
            'For the text [server]\\nport = 8080, the header moves current into a new server table, then port = 8080 stores the integer 8080 there. The result is {server: {port: 8080}}.',
    },
};

export default module;
