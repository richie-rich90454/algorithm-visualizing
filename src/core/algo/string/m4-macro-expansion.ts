/**
 * m4-macro-expansion.ts - m4 Macro Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * m4 is the classic Unix macro processor used by autoconf, make, and many
 * build systems. Text is scanned left to right. An identifier that names a
 * defined macro is replaced by its body, with $1 through $9 bound to the
 * call's arguments and $# bound to how many there are; the replacement is then
 * rescanned, so expansions can expand again. Backtick and apostrophe quote a
 * region and strip one level of quotes. define stores a macro, and dnl deletes
 * the rest of the line. This module runs that subset on a string.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * expansion) bounded by the step budget
 *   Space: O(macros + work + output)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the macro table, one cell per name and body.
 *   - Row 1 holds the pending work string, character by character.
 *   - Row 2 holds the output produced so far.
 *   - meta carries the macro table, the full work and output strings, and the
 *     number of actions taken.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the scan order and the macro table decide every step.
 *   - Terminates: a step budget bounds runaway recursive macros.
 *   - Quoting is honored when collecting arguments, so commas inside quotes
 *     do not split an argument.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface M4Input {
    text?: string;
    maxSteps?: number;
}

const DEFAULT_TEXT = "define(`greet', `Hello, $1!')dnl\ngreet(`world') `and bye'";

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function isIdentStart(c: string): boolean {
    return /[A-Za-z_]/.test(c);
}

function isIdentPart(c: string): boolean {
    return /[A-Za-z0-9_]/.test(c);
}

/** Remove exactly one level of surrounding m4 quotes. */
function unquote(text: string): string {
    let out = "";
    let depth = 0;
    for (const c of text) {
        if (c === "`") {
            depth += 1;
            if (depth > 1) out += c;
        } else if (c === "'" && depth > 0) {
            depth -= 1;
            if (depth > 0) out += c;
        } else {
            out += c;
        }
    }
    return out;
}

/** Collect a parenthesized argument list starting at the '(' at position start. */
function collectArgs(text: string, start: number): { args: string[]; end: number } | null {
    let depth = 0;
    let quote = 0;
    let current = "";
    const args: string[] = [];
    for (let i = start; i < text.length; i += 1) {
        const c = text[i] as string;
        if (c === "`") {
            quote += 1;
            if (depth > 0) current += c;
        } else if (c === "'" && quote > 0) {
            quote -= 1;
            if (depth > 0) current += c;
        } else if (quote > 0) {
            current += c;
        } else if (c === "(") {
            depth += 1;
            if (depth > 1) current += c;
        } else if (c === ")") {
            depth -= 1;
            if (depth === 0) {
                args.push(current);
                return { args, end: i + 1 };
            }
            current += c;
        } else if (c === "," && depth === 1) {
            args.push(current);
            current = "";
        } else {
            current += c;
        }
    }
    return null;
}

/** Bind $0, $1..$9, and $# in a macro body. */
function substitute(body: string, name: string, args: string[]): string {
    let out = "";
    for (let i = 0; i < body.length; i += 1) {
        const c = body[i] as string;
        if (c === "$" && i + 1 < body.length) {
            const next = body[i + 1] as string;
            if (next === "#") {
                out += String(args.length);
                i += 1;
                continue;
            }
            if (/\d/.test(next)) {
                const index = Number(next);
                out += index === 0 ? name : (args[index - 1] ?? "");
                i += 1;
                continue;
            }
        }
        out += c;
    }
    return out;
}

function displayChar(c: string): string {
    if (c === "\n") return "\\n";
    if (c === "\t") return "\\t";
    return c;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as M4Input | null) ?? {};
    const text =
        typeof task.text === "string" && task.text.length > 0
            ? task.text.slice(0, 120)
            : DEFAULT_TEXT;
    const maxSteps = clampInt(task.maxSteps, 200, 1, 400);
    const macros = new Map<string, string>();
    let work = text;
    let output = "";
    let steps = 0;
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        let index = 0;
        for (const [name, body] of macros) {
            entities.push({
                id: `macro-${name}`,
                type: "cell",
                label: `${name} -> ${body}`,
                value: body,
                state: "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, name },
            });
            index += 1;
        }
        [...work].slice(0, 48).forEach((c, i) => {
            entities.push({
                id: `work-${i}`,
                type: "character",
                label: displayChar(c),
                value: c,
                state: i === 0 ? "active" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: i },
            });
        });
        [...output].slice(0, 48).forEach((c, i) => {
            entities.push({
                id: `out-${i}`,
                type: "character",
                label: displayChar(c),
                value: c,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: i },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                macros: Object.fromEntries(macros),
                work: work.slice(0, 160),
                output: output.slice(0, 160),
                steps,
                ...extra,
            },
        };
    };

    yield frame(0, `Read ${text.length} character(s) of m4 input with an empty macro table.`);

    while (work.length > 0 && steps < maxSteps) {
        const head = work[0] as string;

        if (head === "`") {
            let depth = 0;
            let end = -1;
            for (let i = 0; i < work.length; i += 1) {
                const c = work[i] as string;
                if (c === "`") depth += 1;
                else if (c === "'") {
                    depth -= 1;
                    if (depth === 0) {
                        end = i;
                        break;
                    }
                }
            }
            const inner = end < 0 ? work.slice(1) : work.slice(1, end);
            output += inner;
            work = end < 0 ? "" : work.slice(end + 1);
            steps += 1;
            yield frame(2, `Quoted region: copy "${inner}" literally and drop one quote level.`);
            continue;
        }

        if (isIdentStart(head)) {
            let end = 1;
            while (end < work.length && isIdentPart(work[end] as string)) end += 1;
            const name = work.slice(0, end);
            const known = name === "define" || name === "dnl" || macros.has(name);

            if (!known) {
                output += name;
                work = work.slice(end);
                steps += 1;
                yield frame(3, `'${name}' is not a macro, so copy it to the output.`);
                continue;
            }

            let args: string[] = [];
            let consumed = end;
            if (work[end] === "(") {
                const parsed = collectArgs(work, end);
                if (parsed) {
                    args = parsed.args.map((arg) => unquote(arg.trimStart()));
                    consumed = parsed.end;
                }
            }
            steps += 1;
            yield frame(
                4,
                `Call ${name} with ${args.length} argument(s): ${args.map((a) => `"${a}"`).join(", ")}.`,
                { macro: name, args },
            );

            if (name === "define") {
                const macroName = args[0] ?? "";
                const body = args[1] ?? "";
                if (macroName.length > 0) macros.set(macroName, body);
                work = work.slice(consumed);
                yield frame(6, `define stores ${macroName} -> "${body}" and expands to nothing.`);
            } else if (name === "dnl") {
                const newline = work.indexOf("\n", consumed);
                work = newline < 0 ? "" : work.slice(newline + 1);
                yield frame(6, "dnl deletes the rest of the line, including its newline.");
            } else {
                const body = macros.get(name) ?? "";
                const expansion = substitute(body, name, args);
                work = expansion + work.slice(consumed);
                yield frame(
                    5,
                    `Expand ${name} to "${expansion}" and rescan it before the remaining text.`,
                    { expansion },
                );
            }
            continue;
        }

        let end = 1;
        while (end < work.length && work[end] !== "`" && !isIdentStart(work[end] as string)) {
            end += 1;
        }
        const chunk = work.slice(0, end);
        output += chunk;
        work = work.slice(end);
        steps += 1;
        yield frame(1, `Copy plain text "${chunk}" to the output.`);
    }

    if (steps >= maxSteps) {
        yield frame(1, `Stop: the step budget of ${maxSteps} is exhausted while rescanning.`);
    }
    yield frame(7, `Done: the expanded text is "${output}".`);
}

const module: AlgorithmModule = {
    id: "m4-macro-expansion",
    name: "m4 Macro Expansion",
    category: "string",
    complexity: { time: "O(steps * expansion)", space: "O(macros + work + output)" },
    defaultInput: { text: DEFAULT_TEXT, maxSteps: 200 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the input text with an empty macro table",
        "scan the next character: a quote, an identifier, or plain text",
        "a quoted section is copied literally with one level of quotes removed",
        "an identifier is a macro only if it is defined; otherwise copy it",
        "for a defined macro, collect its parenthesized arguments",
        "substitute $1..$9 and $# in the body, then rescan the expansion",
        "define stores a macro and expands to nothing; dnl skips to the end of the line",
        "done: output the fully expanded text",
    ],
    education: {
        intuition:
            "Macro expansion is string rewriting with a twist: the replacement is scanned again, so a macro can expand into other macro calls. That is why m4 is powerful enough to generate whole configuration files, and also why runaway recursion is a real hazard. Quoting is the escape hatch that lets an argument reach a macro without being expanded first, and $1, $2, and $# are how a macro body refers to what it was called with.",
        invariants: [
            "The output is final: nothing appended to it is ever rescanned.",
            "The work string is always the unprocessed suffix of the text plus any pending expansions.",
            "A macro name expands only when it is in the table at the moment it is scanned.",
            "Arguments are split on top-level commas only, so quoted or nested commas stay inside one argument.",
        ],
        correctness:
            "Each step handles the first token of the work string. Plain text and quoted regions are copied verbatim, identifiers that are not macros are copied unchanged, and a defined macro is replaced by its body with the arguments substituted. Prepending the expansion to the remaining work is exactly a rescan, so nested macros are processed in order. By induction on the number of steps, the concatenation of the output and the work string always equals the original text with zero or more pending rewrites applied, and when the work string empties the output is the fully expanded text.",
        complexityRationale:
            "Every action consumes at least one character of the work string or performs one rewrite, and the step budget caps the total, so the running time is bounded by the budget times the cost of handling one token. The macro table, the work string, and the output together hold the input plus all expansions produced so far, which bounds the space.",
        uses: [
            "Autoconf and the configure scripts shipped with Unix projects",
            "Make, sendmail, and other build or configuration pipelines",
            "Generating boilerplate source code in C and assembly projects",
            "Teaching textual macro systems and their hygiene problems",
        ],
        references: [
            "m4(1), the GNU m4 manual, GNU Project",
            "B. Kernighan and D. Ritchie, The M4 Macro Processor, Unix Programmer's Manual, 1977",
            "B. Kernighan and R. Pike, The Unix Programming Environment, Prentice Hall, 1984",
        ],
        workedExample:
            "The default input defines greet as Hello, $1! and uses dnl to drop the rest of that line. The call greet(`world') binds $1 to world, so the body becomes Hello, world! and is rescanned. The trailing quoted text `and bye' is then copied verbatim with its quotes removed, giving Hello, world! and bye.",
    },
};

export default module;
