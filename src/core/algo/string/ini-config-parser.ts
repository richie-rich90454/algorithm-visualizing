/**
 * ini-config-parser.ts - Line-oriented INI configuration reader.
 *
 * INI files are a sequence of lines. A line of the form [name] starts a
 * section, a line of the form key = value stores an entry in the current
 * section, and blank lines or lines beginning with ; or # are comments. This
 * module trims each line, strips inline comments and matching quotes from the
 * value, and builds a nested mapping from section names to key/value pairs.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the parsed mapping
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Event {
    pos: number;
    codeLine: number;
    description: string;
}

interface Outcome {
    events: Event[];
    config: Record<string, Record<string, string>>;
    entries: number;
    invalidLines: number[];
}

/** Remove one pair of matching surrounding quotes, if present. */
function unquote(value: string): string {
    if (value.length >= 2) {
        const first = value[0];
        const last = value[value.length - 1];
        if ((first === '"' || first === "'") && first === last) return value.slice(1, -1);
    }
    return value;
}

/** Cut an inline comment that starts with whitespace followed by ; or #. */
function stripInlineComment(value: string): string {
    for (let i = 1; i < value.length; i += 1) {
        const ch = value[i] as string;
        if ((ch === ";" || ch === "#") && /\s/.test(value[i - 1] as string)) {
            return value.slice(0, i).trim();
        }
    }
    return value;
}

/**
 * Parse an INI document.
 *
 * @param text The configuration text.
 * @returns Events, the nested mapping, and any malformed line numbers.
 */
function parse(text: string): Outcome {
    const events: Event[] = [];
    const config: Record<string, Record<string, string>> = {};
    const invalidLines: number[] = [];
    const lines = text.split(/\r?\n/);
    let section = "global";
    let entries = 0;
    let offset = 0;

    const record = (pos: number, codeLine: number, description: string): void => {
        events.push({ pos, codeLine, description });
    };
    const ensureSection = (name: string): Record<string, string> => {
        if (!Object.prototype.hasOwnProperty.call(config, name)) {
            Object.defineProperty(config, name, {
                value: {},
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }
        return config[name] as Record<string, string>;
    };

    record(0, 0, "Start with the global section and an empty mapping.");

    lines.forEach((rawLine, lineIndex) => {
        const lineStart = offset;
        offset += rawLine.length + 1;
        record(lineStart, 1, `Read line ${lineIndex + 1}.`);

        const line = rawLine.trim();
        record(lineStart, 2, `Trim line ${lineIndex + 1} to ${JSON.stringify(line)}.`);

        if (line.length === 0 || line.startsWith(";") || line.startsWith("#")) {
            record(lineStart, 3, "Blank line or comment: skip it.");
            return;
        }

        const sectionMatch = /^\[([^\]]+)\]$/.exec(line);
        if (sectionMatch) {
            section = (sectionMatch[1] as string).trim();
            ensureSection(section);
            record(lineStart, 4, `Switch to section "${section}".`);
            return;
        }

        const equals = line.indexOf("=");
        if (equals < 0) {
            invalidLines.push(lineIndex + 1);
            record(lineStart, 5, "No = found, so the line cannot be stored.");
            return;
        }

        const key = line.slice(0, equals).trim();
        const value = unquote(stripInlineComment(line.slice(equals + 1).trim()));
        record(
            lineStart,
            5,
            `Split into key ${JSON.stringify(key)} and value ${JSON.stringify(value)}.`,
        );

        ensureSection(section)[key] = value;
        entries += 1;
        record(lineStart, 6, `Store ${key} = ${value} in "${section}".`);
    });

    record(
        text.length,
        7,
        `Done: ${entries} entr${entries === 1 ? "y" : "ies"} in ${Object.keys(config).length} section(s).`,
    );
    return { events, config, entries, invalidLines };
}

function makeText(text: string, cursor: number, final = false): VisualEntity[] {
    return makeCharacters(text, "ini").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const char = String(entity.metadata["char"]);
        const state: EntityState = final
            ? "sorted"
            : index === cursor
              ? "comparing"
              : index < cursor
                ? "visited"
                : "unvisited";
        return { ...entity, label: char === " " ? "SP" : char === "\n" ? "NL" : char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw =
        typeof task.text === "string"
            ? task.text
            : "; demo\n[server]\nhost = example.com\nport = 8080\n\n[database]\nuser = admin";
    const text = raw.slice(0, 400);
    const outcome = parse(text);

    let step = 0;
    const frame = (
        cursor: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, cursor, final),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            section: "",
            entries: outcome.entries,
            invalid: outcome.invalidLines.slice(),
            ...meta,
        },
    });

    yield frame(0, `Parse an INI document of length ${text.length}.`, 0);
    step += 1;
    for (const event of outcome.events) {
        yield frame(event.pos, event.description, event.codeLine, { pos: event.pos });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) done.set(i, "sorted");
    yield {
        stepNumber: step,
        entities: makeText(text, text.length, true).map((entity) => ({
            ...entity,
            state: done.get(Number(entity.metadata["index"])) ?? "idle",
        })),
        edges: [],
        description: `Done: ${outcome.entries} entr${outcome.entries === 1 ? "y" : "ies"} parsed.`,
        codeLineNumber: 7,
        layout: "text",
        meta: {
            config: outcome.config,
            entries: outcome.entries,
            invalid: outcome.invalidLines.slice(),
        },
    };
}

const module: AlgorithmModule = {
    id: "ini-config-parser",
    name: "INI Configuration Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        text: "; demo\n[server]\nhost = example.com\nport = 8080\n\n[database]\nuser = admin",
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the global section and an empty mapping",
        "for each line of the input",
        "trim the line and the value",
        "skip blank lines and comments starting with ; or #",
        "if the line is [name], switch to section name",
        "else split at the first = into key and value",
        "store the pair in the section, replacing duplicates",
        "done: return the nested mapping",
    ],
    education: {
        intuition:
            "INI is one of the oldest configuration formats: a flat list of lines where brackets mark sections and an equals sign separates a key from its value. Everything else is a comment or noise. The parser only needs to remember the current section while walking the lines.",
        invariants: [
            "Every stored key sits in the section that was most recently opened.",
            "A later assignment to the same key replaces the earlier value.",
            "Comment and blank lines never change the mapping.",
        ],
        correctness:
            "Processing the lines in order mirrors the file's own structure: a section header updates the active section, and an assignment writes into that section. Because the mapping is updated exactly once per assignment, the final state equals the last value written for each key. Lines that cannot be interpreted are reported rather than silently accepted.",
        complexityRationale:
            "Each character is trimmed or scanned a constant number of times, and each assignment touches one key. The mapping stores at most one entry per distinct key, so time and space are linear in the input size.",
        uses: [
            "Reading .ini and .cfg files from desktop applications",
            "Parsing Windows-style configuration files",
            "Loading small settings files in build scripts",
        ],
        references: [
            "Python configparser documentation, INI file structure",
            "Eric S. Raymond, The Art of Unix Programming, configuration file conventions",
        ],
        workedExample:
            'For "[server]\\nhost = example.com\\nport = 8080" the first line opens the server section and the next two lines store host and port, giving { server: { host: "example.com", port: "8080" } }.',
    },
};

export default module;
