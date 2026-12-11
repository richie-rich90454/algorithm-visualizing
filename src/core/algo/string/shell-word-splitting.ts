/**
 * shell-word-splitting.ts - POSIX-style shell word splitting.
 *
 * A shell command line is not split on spaces alone: quotes group text into a
 * single word, and backslashes escape the next character. This module walks the
 * line with a small state machine that tracks whether it is inside single
 * quotes, double quotes, or no quotes, and emits the resulting words. Adjacent
 * quoted and unquoted pieces join into the same word, and an empty quoted word
 * such as "" is kept.
 *
 *   Time:  O(n) for n characters
 *   Space: O(n) for the words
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
    words: string[];
}

/**
 * Split a command line into words.
 *
 * @param text The command line.
 * @returns Events and the resulting words.
 */
function split(text: string): Outcome {
    const events: Event[] = [];
    const words: string[] = [];
    let word = "";
    let started = false;
    let quote: "'" | '"' | null = null;
    let pos = 0;

    const record = (codeLine: number, description: string): void => {
        events.push({ pos, codeLine, description });
    };

    record(0, "Start with an empty word and an empty list.");

    while (pos < text.length) {
        const ch = text[pos] as string;
        record(1, `Read ${JSON.stringify(ch)} at position ${pos}.`);

        if (quote === "'") {
            if (ch === "'") {
                quote = null;
                record(3, "Close the single quote.");
            } else {
                word += ch;
                record(3, `Copy ${JSON.stringify(ch)} literally inside single quotes.`);
            }
            pos += 1;
            continue;
        }

        if (quote === '"') {
            if (ch === '"') {
                quote = null;
                record(4, "Close the double quote.");
                pos += 1;
            } else if (ch === "\\" && ['"', "\\", "$", "`"].includes(text[pos + 1] ?? "")) {
                const next = text[pos + 1] as string;
                word += next;
                record(5, `A backslash escapes ${JSON.stringify(next)} inside double quotes.`);
                pos += 2;
            } else {
                word += ch;
                record(4, `Copy ${JSON.stringify(ch)} inside double quotes.`);
                pos += 1;
            }
            continue;
        }

        if (ch === " " || ch === "\t" || ch === "\n") {
            if (started) {
                words.push(word);
                record(2, `Whitespace finishes word ${words.length}: ${JSON.stringify(word)}.`);
                word = "";
                started = false;
            } else {
                record(2, "Skip whitespace between words.");
            }
            pos += 1;
        } else if (ch === "'") {
            quote = "'";
            started = true;
            record(3, "Open a single quote.");
            pos += 1;
        } else if (ch === '"') {
            quote = '"';
            started = true;
            record(4, "Open a double quote.");
            pos += 1;
        } else if (ch === "\\") {
            const next = text[pos + 1];
            if (next !== undefined) {
                word += next;
                pos += 2;
                record(5, `A backslash escapes ${JSON.stringify(next)}.`);
            } else {
                word += ch;
                pos += 1;
                record(5, "A trailing backslash is kept literally.");
            }
            started = true;
        } else {
            word += ch;
            started = true;
            record(6, `Append ${JSON.stringify(ch)} to the current word.`);
            pos += 1;
        }
    }

    if (started) words.push(word);
    record(7, `Done: ${words.length} word(s).`);
    return { events, words };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text, "shell").map((entity) => {
        const index = Number(entity.metadata["index"]);
        const char = String(entity.metadata["char"]);
        const label = char === " " ? "SP" : char === "\t" ? "TAB" : char === "\n" ? "NL" : char;
        return { ...entity, label, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw =
        typeof task.text === "string"
            ? task.text
            : "echo \"hello world\" 'single $HOME' path\\ with\\ spaces";
    const text = raw.slice(0, 300);
    const outcome = split(text);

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
        meta: { words: outcome.words.slice(), ...meta },
    });

    yield frame(new Map(), `Split a command line of length ${text.length}.`, 0);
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
    yield frame(done, `Done: ${JSON.stringify(outcome.words)}.`, 7);
}

const module: AlgorithmModule = {
    id: "shell-word-splitting",
    name: "Shell Word Splitting",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "echo \"hello world\" 'single $HOME' path\\ with\\ spaces" },
    visualType: "text",
    run,
    pseudocode: [
        "start with an empty word and an empty list",
        "read the next character",
        "unquoted whitespace finishes the current word",
        "single quotes copy characters literally until the closing quote",
        "double quotes copy characters and honor escapes until the closing quote",
        "a backslash takes the next character literally",
        "otherwise append the character to the current word",
        "done: return the words",
    ],
    education: {
        intuition:
            "The shell has to decide where one argument ends and the next begins. Whitespace is the default separator, but quotes turn it off: text inside quotes stays in the same word even when it contains spaces. Backslashes protect a single character. The result is a list of words, each built from one or more adjacent pieces.",
        invariants: [
            "The characters collected in the current word are exactly the unquoted text seen since the word started.",
            "Quotes are removed from the result but never from the grouping decision.",
            "Whitespace inside quotes never ends a word.",
        ],
        correctness:
            "The state machine has one state per quoting context, and each character is handled by exactly the rule for its context. Concatenating the pieces of a word in input order reproduces the word a POSIX shell would pass to a program for this subset. A word is emitted exactly when an unquoted separator or the end of input closes it, so no word is lost or duplicated.",
        complexityRationale:
            "Every character is examined once and appended to at most one word. The words together hold at most n characters, so time and space are linear.",
        uses: [
            "Tokenizing command lines in a terminal emulator or web shell",
            "Parsing argument strings in test harnesses",
            "Teaching state machines on a familiar problem",
        ],
        references: [
            "IEEE Std 1003.1, Shell Command Language, Section 2.2 Quoting",
            "Kernighan and Pike, The Unix Programming Environment, Chapter 3",
        ],
        workedExample:
            "For `echo \"hello world\" 'single $HOME'` the first word is echo, the double-quoted run keeps the space so the second word is hello world, and the single-quoted run keeps $HOME literally as the third word.",
    },
};

export default module;
