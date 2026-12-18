/**
 * ansi-escape-parser.ts - Turn terminal escape sequences into styled runs.
 *
 * A terminal stream mixes printable text with control sequences that start
 * with ESC [ and end with a letter. The SGR command (final byte m) changes
 * colors and attributes; other commands such as K move or erase the cursor.
 * This parser scans the stream, applies SGR codes to a running style, and
 * emits one segment per run of text that shares that style.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the decoded segments
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Style {
    fg: string;
    bg: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
}

interface Segment {
    text: string;
    fg: string;
    bg: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
}

interface Event {
    pos: number;
    codeLine: number;
    description: string;
}

const DEFAULT_STYLE: Style = {
    fg: "default",
    bg: "default",
    bold: false,
    italic: false,
    underline: false,
};

const FOREGROUND = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];
const BACKGROUND = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

const MAX_EVENTS = 160;

/** Apply a semicolon-separated SGR parameter list to the running style. */
function applySgr(params: string, style: Style): void {
    const codes = params === "" ? [0] : params.split(";").map((part) => Number(part) || 0);
    for (const code of codes) {
        if (code === 0) Object.assign(style, DEFAULT_STYLE);
        else if (code === 1) style.bold = true;
        else if (code === 3) style.italic = true;
        else if (code === 4) style.underline = true;
        else if (code === 22) style.bold = false;
        else if (code === 23) style.italic = false;
        else if (code === 24) style.underline = false;
        else if (code >= 30 && code <= 37) style.fg = FOREGROUND[code - 30] as string;
        else if (code === 39) style.fg = "default";
        else if (code >= 90 && code <= 97) style.fg = `bright-${FOREGROUND[code - 90]}`;
        else if (code >= 40 && code <= 47) style.bg = BACKGROUND[code - 40] as string;
        else if (code === 49) style.bg = "default";
    }
}

/** A short human-readable summary of a style. */
function describeStyle(style: Style): string {
    const parts: string[] = [];
    if (style.bold) parts.push("bold");
    if (style.italic) parts.push("italic");
    if (style.underline) parts.push("underline");
    parts.push(`${style.fg} on ${style.bg}`);
    return parts.join(", ");
}

/**
 * Decode the escape stream.
 *
 * @param text The raw terminal text.
 * @returns Events, styled segments, and the plain text.
 */
function parse(text: string): { events: Event[]; segments: Segment[]; plain: string } {
    const events: Event[] = [];
    const segments: Segment[] = [];
    const style: Style = { ...DEFAULT_STYLE };
    let buffer = "";
    let pos = 0;

    const record = (codeLine: number, description: string): void => {
        if (events.length < MAX_EVENTS) events.push({ pos, codeLine, description });
    };
    const flush = (): void => {
        if (buffer.length > 0) {
            segments.push({ text: buffer, ...style });
            buffer = "";
        }
    };

    record(0, "Start with the default terminal style.");
    while (pos < text.length) {
        const ch = text[pos] as string;
        record(1, `Scan character ${pos}.`);
        if (ch === "\u001b" && text[pos + 1] === "[") {
            record(2, "ESC [ begins a control sequence.");
            let j = pos + 2;
            let params = "";
            // Parameter bytes (including private markers such as ?) then intermediates, then the final byte.
            while (j < text.length && /[0-9;:?<=>]/.test(text[j] as string)) {
                params += text[j] as string;
                j += 1;
            }
            while (j < text.length && /[ -/]/.test(text[j] as string)) j += 1;
            const final = text[j] ?? "";
            record(3, `Read parameters "${params}" and final byte "${final || "none"}".`);
            if (final === "m") {
                flush();
                applySgr(params, style);
                record(4, `Apply SGR ${params || "0"}: ${describeStyle(style)}.`);
            } else {
                record(4, `Command "${final || "none"}" is not a style change, so keep the style.`);
            }
            pos = final === "" ? j : j + 1;
            continue;
        }
        buffer += ch;
        record(1, `Append ${JSON.stringify(ch)} to the current segment.`);
        pos += 1;
    }
    flush();
    record(5, `Done: ${segments.length} styled segment(s).`);
    return { events, segments, plain: segments.map((segment) => segment.text).join("") };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text, "ansi").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const char = String(entity.metadata["char"]);
        const label = char === "\u001b" ? "ESC" : char === " " ? "SP" : char;
        return { ...entity, label, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw =
        typeof task.text === "string"
            ? task.text
            : "\u001b[1;31mHello\u001b[0m \u001b[32mworld\u001b[0m\u001b[K!";
    const text = raw.slice(0, 300);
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
        meta: {
            segments: outcome.segments as unknown as MetaValue[],
            plain: outcome.plain,
            ...meta,
        },
    });

    yield frame(new Map(), `Parse a terminal stream of length ${text.length}.`, 0);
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
    yield frame(
        done,
        `Decoded ${outcome.segments.length} segment(s): ${JSON.stringify(outcome.plain)}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "ansi-escape-parser",
    name: "ANSI Escape Sequence Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "\u001b[1;31mHello\u001b[0m \u001b[32mworld\u001b[0m\u001b[K!" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the default style and an empty segment buffer",
        "scan one character; append ordinary characters to the current segment",
        "on ESC followed by [, begin a control sequence",
        "read parameter digits and semicolons until the final byte",
        "if the final byte is m apply the SGR parameters, otherwise keep the style",
        "done: return the styled segments and the plain text",
    ],
    education: {
        intuition:
            "Terminal output is a stream of printable characters punctuated by invisible commands. The most common command is Select Graphic Rendition (SGR), which sets colors, bold, underline, and so on until the next command changes them. The parser keeps one running style, applies each SGR code to it, and slices the text into runs that share the same style.",
        invariants: [
            "The style in force at any position is the result of every SGR code seen so far.",
            "Every non-control character is appended to exactly one segment.",
            "Control sequences are consumed whole and never appear in the output text.",
        ],
        correctness:
            "The scanner recognizes a control sequence exactly when ESC is followed by [, and it consumes through the first byte that is not a parameter character. For SGR that byte is m and the parameter list is applied in order, matching the terminal's own interpretation. All other bytes are appended to the buffer, so concatenating the segments reproduces the input with the escape sequences removed.",
        complexityRationale:
            "Each character is inspected a constant number of times and appended at most once. The segments together hold at most n characters, so both time and space are linear in the input size.",
        uses: [
            "Rendering colored build or test output in a web terminal",
            "Sanitizing escape sequences before displaying untrusted logs",
            "Converting terminal transcripts to styled HTML",
        ],
        references: [
            "ECMA-48, Control Functions for Coded Character Sets, SGR section",
            "XTerm Control Sequences, Thomas Dickey",
        ],
        workedExample:
            'For "\\u001b[1;31mHi\\u001b[0m" the first sequence sets bold and red, so "Hi" becomes one bold red segment, and the final 0 resets the style for anything that follows.',
    },
};

export default module;
