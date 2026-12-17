/**
 * sed-stream-editor.ts - sed Stream Editor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * sed reads its input one line at a time into the pattern space, runs a list of
 * editing commands on it, and writes the result to the output. This module
 * runs a compact subset: an optional address (a line number, $ for the last
 * line, or /regex/), followed by s/regex/replacement/[g], p (print), or d
 * (delete). Commands run in script order on every line, and an address limits
 * a command to the lines it matches. Regular expressions use the host
 * engine's syntax, which is a documented simplification of POSIX sed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(lines * commands * line length) in the worst case
 *   Space: O(output) for the edited lines
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the input lines; the current line is YELLOW.
 *   - Row 1 holds the script commands; the current command is YELLOW.
 *   - Row 2 holds the output lines produced so far in GREEN.
 *   - Row 3 holds the pattern space, the line as currently edited.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: commands are applied in script order.
 *   - Terminates: each line runs each command at most once.
 *   - A bad regular expression or malformed command is reported, not thrown.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Address =
    | { kind: "none" }
    | { kind: "line"; value: number }
    | { kind: "last" }
    | { kind: "regex"; pattern: string };

interface Command {
    raw: string;
    address: Address;
    op: "s" | "p" | "d" | "?";
    regex?: string;
    replacement?: string;
    global?: boolean;
}

interface SedInput {
    script?: unknown;
    lines?: unknown;
}

const DEFAULT_SCRIPT = ["s/cat/dog/g", "2p", "/fox/d"];
const DEFAULT_LINES = ["the cat sat", "a cat naps", "fox trots", "the end"];

/** Find the next occurrence of ch at or after from, skipping backslash escapes. */
function findUnescaped(text: string, ch: string, from: number): number {
    for (let i = from; i < text.length; i += 1) {
        if (text[i] === "\\") {
            i += 1;
        } else if (text[i] === ch) {
            return i;
        }
    }
    return -1;
}

function parseCommand(raw: string): Command {
    const text = raw.trim();
    let rest = text;
    let address: Address = { kind: "none" };

    if (rest.startsWith("/")) {
        const end = findUnescaped(rest, "/", 1);
        if (end > 0) {
            address = { kind: "regex", pattern: rest.slice(1, end) };
            rest = rest.slice(end + 1);
        }
    } else if (rest.startsWith("$")) {
        address = { kind: "last" };
        rest = rest.slice(1);
    } else {
        const digits = /^\d+/.exec(rest);
        if (digits) {
            address = { kind: "line", value: Number(digits[0]) };
            rest = rest.slice(digits[0].length);
        }
    }

    const op = rest[0];
    if (op === "p" || op === "d") {
        return { raw: text, address, op };
    }
    if (op === "s") {
        const delim = rest[1] ?? "/";
        const patternEnd = findUnescaped(rest, delim, 2);
        if (patternEnd < 0) return { raw: text, address, op: "?" };
        const replacementEnd = findUnescaped(rest, delim, patternEnd + 1);
        if (replacementEnd < 0) return { raw: text, address, op: "?" };
        const flags = rest.slice(replacementEnd + 1);
        return {
            raw: text,
            address,
            op: "s",
            regex: rest.slice(2, patternEnd).replace(new RegExp(`\\\\${delim}`, "g"), delim),
            replacement: rest
                .slice(patternEnd + 1, replacementEnd)
                .replace(new RegExp(`\\\\${delim}`, "g"), delim),
            global: flags.includes("g"),
        };
    }
    return { raw: text, address, op: "?" };
}

function normalize(input: unknown): { script: string[]; lines: string[] } {
    const task = (input as SedInput | null) ?? {};
    const script = Array.isArray(task.script)
        ? (task.script as unknown[])
              .filter(
                  (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
              )
              .slice(0, 8)
        : DEFAULT_SCRIPT;
    const lines = Array.isArray(task.lines)
        ? (task.lines as unknown[])
              .filter((entry): entry is string => typeof entry === "string")
              .slice(0, 12)
              .map((entry) => entry.slice(0, 80))
        : DEFAULT_LINES;
    return {
        script: script.length > 0 ? script : DEFAULT_SCRIPT,
        lines: lines.length > 0 ? lines : DEFAULT_LINES,
    };
}

/** Translate a sed replacement (& and \\1) into a JavaScript replacement. */
function jsReplacement(replacement: string): string {
    return replacement
        .replace(/\$/g, "$$$$")
        .replace(/&/g, "$$&")
        .replace(/\\(\d)/g, (_whole, digit: string) => `$${digit}`);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { script, lines } = normalize(input);
    const commands = script.map(parseCommand);
    const output: string[] = [];

    let lineIndex = -1;
    let commandIndex = -1;
    let pattern = "";
    let deleted = false;
    let error = "";
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        lines.forEach((value, index) => {
            let state: EntityState = "idle";
            if (index === lineIndex) state = deleted ? "error" : "comparing";
            else if (index < lineIndex) state = "visited";
            entities.push({
                id: `line-${index}`,
                type: "cell",
                label: value,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, number: index + 1 },
            });
        });
        commands.forEach((command, index) => {
            let state: EntityState = "idle";
            if (index === commandIndex) state = "comparing";
            else if (index < commandIndex) state = "visited";
            entities.push({
                id: `cmd-${index}`,
                type: "cell",
                label: command.raw,
                value: command.raw,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, op: command.op },
            });
        });
        output.forEach((value, index) => {
            entities.push({
                id: `out-${index}`,
                type: "cell",
                label: value,
                value,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index },
            });
        });
        entities.push({
            id: "pattern",
            type: "cell",
            label: pattern,
            value: pattern,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 3, col: 0 },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                line: lineIndex,
                command: commandIndex,
                pattern,
                output: [...output],
                deleted,
                error,
                ...extra,
            },
        };
    };

    yield frame(0, `Read ${script.length} command(s) and ${lines.length} input line(s).`);

    for (let index = 0; index < lines.length; index += 1) {
        lineIndex = index;
        pattern = lines[index] as string;
        deleted = false;
        commandIndex = -1;
        yield frame(5, `Load line ${index + 1} into the pattern space: "${pattern}".`);

        for (let k = 0; k < commands.length; k += 1) {
            const command = commands[k] as Command;
            commandIndex = k;
            yield frame(2, `Run command ${k + 1}: ${command.raw}.`);

            let applies = true;
            if (command.address.kind !== "none") {
                let matched = false;
                let detail = "";
                if (command.address.kind === "line") {
                    matched = index + 1 === command.address.value;
                    detail = `line number ${command.address.value}`;
                } else if (command.address.kind === "last") {
                    matched = index === lines.length - 1;
                    detail = "the last line";
                } else {
                    detail = `/${command.address.pattern}/`;
                    try {
                        matched = new RegExp(command.address.pattern).test(pattern);
                    } catch {
                        error = `invalid address /${command.address.pattern}/`;
                    }
                }
                yield frame(
                    3,
                    `Test address ${detail} against line ${index + 1}: ${matched ? "matches" : "does not match"}.`,
                );
                applies = matched;
            }

            if (!applies) {
                yield frame(4, `Address did not match, so skip ${command.raw}.`);
                continue;
            }

            if (command.op === "s") {
                try {
                    const regex = new RegExp(command.regex ?? "", command.global ? "g" : "");
                    const before = pattern;
                    pattern = pattern.replace(regex, jsReplacement(command.replacement ?? ""));
                    yield frame(1, `Substitute: "${before}" becomes "${pattern}".`, {
                        regex: command.regex ?? "",
                        replacement: command.replacement ?? "",
                    });
                } catch {
                    error = `invalid regular expression /${command.regex ?? ""}/`;
                    yield frame(1, `Substitution failed: ${error}.`);
                }
            } else if (command.op === "p") {
                output.push(pattern);
                yield frame(7, `Print the pattern space: "${pattern}".`);
            } else if (command.op === "d") {
                deleted = true;
                yield frame(8, "Delete the pattern space and stop running commands on this line.");
                break;
            } else {
                error = `malformed command "${command.raw}"`;
                yield frame(2, `Skip malformed command: ${error}.`);
            }
        }

        if (!deleted) {
            output.push(pattern);
            yield frame(6, `End of line ${index + 1}: append "${pattern}" to the output.`);
        } else {
            yield frame(6, `End of line ${index + 1}: it was deleted, so nothing is appended.`);
        }
    }

    yield frame(9, `Done: ${output.length} output line(s): [${output.join(" | ")}].`);
}

const module: AlgorithmModule = {
    id: "sed-stream-editor",
    name: "sed Stream Editor",
    category: "string",
    complexity: { time: "O(lines * commands * line length)", space: "O(output)" },
    defaultInput: { script: DEFAULT_SCRIPT, lines: DEFAULT_LINES },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the script and the input lines",
        "s: replace every match in the pattern space, honoring the g flag",
        "take the next script command",
        "if it has an address, test it against the line number or the pattern space",
        "if the address does not match, skip the command",
        "load the next input line into the pattern space",
        "at the end of the line, append a surviving pattern space and continue",
        "p: append the pattern space to the output",
        "d: delete the line and stop running commands on it",
        "done: report the output lines",
    ],
    education: {
        intuition:
            "sed is a tiny language built around one variable, the pattern space, and a script that transforms it line by line. Each command is an optional address plus an action: the address decides whether the action runs on this line, and the actions either rewrite the pattern space, copy it to the output, or discard it. Because the script is applied independently to every line, sed is a streaming filter with constant memory per line.",
        invariants: [
            "The pattern space always holds the current line after the commands applied so far.",
            "A command with an address runs only when that address matches the current line.",
            "Commands run in script order, and d stops the rest of the script for this line.",
            "Every non-deleted line is appended to the output exactly once at the end.",
        ],
        correctness:
            "For each line, the inner loop applies each command exactly as sed defines it: an address gates the action, s replaces matches in the pattern space, p copies the pattern space, and d discards it and ends the script for that line. Since the pattern space starts as the input line and every action preserves its meaning as the edited line, the final value appended to the output is the correctly edited line. Processing lines independently gives the same output as running sed on the whole stream.",
        complexityRationale:
            "Each line runs each command at most once. A substitution scans the line once per command, so the worst case is the number of lines times the number of commands times the line length. The output holds at most one entry per printed or surviving line, which bounds the space.",
        uses: [
            "Streaming text transformation in shell pipelines",
            "Editing configuration files in place",
            "Extracting and rewriting log lines",
            "Teaching a small interpreter with an address-and-action language",
        ],
        references: [
            "POSIX.1, sed - stream editor, The Open Group Base Specifications",
            "D. Dougherty and A. Robbins, sed & awk, 2nd edition, O'Reilly, 1997",
            "B. Kernighan and R. Pike, The Unix Programming Environment, Prentice Hall, 1984",
        ],
        workedExample:
            "For the default script, line 2 'a cat naps' is first rewritten to 'a dog naps' by s/cat/dog/g, then printed by 2p because its number is 2, then appended once more at the end. Line 3 'fox trots' matches /fox/ and is deleted, so it never reaches the output.",
    },
};

export default module;
