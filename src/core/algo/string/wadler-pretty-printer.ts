/**
 * wadler-pretty-printer.ts - Combinator pretty printer.
 *
 * A document is built from text, line breaks, concatenation, nesting, and
 * groups. The renderer walks the document with an explicit command stack. A
 * group is rendered flat when its flattened form fits the remaining line,
 * otherwise its line breaks become real newlines. Nested indentation is
 * carried on the stack, so the layout stays linear in the size of the document.
 *
 *   Time:  O(n · w) for n document nodes and page width w
 *   Space: O(n) for the command stack
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

type Doc =
    | { kind: "text"; text: string }
    | { kind: "line" }
    | { kind: "concat"; left: Doc; right: Doc }
    | { kind: "nest"; indent: number; doc: Doc }
    | { kind: "group"; doc: Doc };

type Mode = "flat" | "break";

interface Command {
    indent: number;
    mode: Mode;
    doc: Doc;
}

const text = (value: string): Doc => ({ kind: "text", text: value });
const line: Doc = { kind: "line" };
const concat = (...docs: Doc[]): Doc =>
    docs.reduce((left, right) => ({ kind: "concat", left, right }), text(""));
const nest = (indent: number, doc: Doc): Doc => ({ kind: "nest", indent, doc });
const group = (doc: Doc): Doc => ({ kind: "group", doc });

function join(docs: Doc[], separator: Doc): Doc {
    const parts: Doc[] = [];
    docs.forEach((doc, index) => {
        if (index > 0) parts.push(separator);
        parts.push(doc);
    });
    return concat(...parts);
}

function pretty(value: unknown): Doc {
    if (Array.isArray(value)) {
        if (value.length === 0) return text("[]");
        return group(
            concat(
                text("["),
                nest(2, concat(line, join(value.map(pretty), concat(text(","), line)))),
                line,
                text("]"),
            ),
        );
    }
    if (value !== null && typeof value === "object") {
        const entries = Object.entries(value as Record<string, unknown>);
        if (entries.length === 0) return text("{}");
        const fields = entries.map(([key, item]) =>
            concat(text(`${JSON.stringify(key)}: `), pretty(item)),
        );
        return group(
            concat(
                text("{"),
                nest(2, concat(line, join(fields, concat(text(","), line)))),
                line,
                text("}"),
            ),
        );
    }
    return text(JSON.stringify(value) ?? String(value));
}

function fits(remaining: number, stack: Command[]): boolean {
    let width = remaining;
    const work = [...stack];
    while (width >= 0) {
        const command = work.pop();
        if (!command) return true;
        const doc = command.doc;
        switch (doc.kind) {
            case "text":
                width -= doc.text.length;
                break;
            case "line":
                if (command.mode === "break") return true;
                width -= 1;
                break;
            case "concat":
                work.push({ indent: command.indent, mode: command.mode, doc: doc.right });
                work.push({ indent: command.indent, mode: command.mode, doc: doc.left });
                break;
            case "nest":
                work.push({
                    indent: command.indent + doc.indent,
                    mode: command.mode,
                    doc: doc.doc,
                });
                break;
            case "group":
                work.push({ indent: command.indent, mode: "flat", doc: doc.doc });
                break;
        }
    }
    return false;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { width?: number; value?: unknown } | null) ?? {};
    const width =
        Number.isInteger(task.width) && (task.width as number) > 0 ? (task.width as number) : 40;
    const value =
        task.value !== undefined
            ? task.value
            : {
                  name: "opencode",
                  tags: ["algorithms", "visualization", "string"],
                  nested: { a: 1, b: [2, 3] },
              };
    const document = pretty(value);

    let output = "";
    let column = 0;
    let step = 0;
    let mode: Mode = "break";
    let lastFits = true;
    let groups = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: [...output].map((ch, index) => ({
            id: `out-${index}`,
            type: "character" as const,
            label: ch === "\n" ? "\u21B5" : ch,
            value: ch,
            state: (index === output.length - 1 ? "active" : "sorted") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, newline: ch === "\n" },
        })),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { output, column, mode, width, groups, lastFits, ...meta },
    });

    yield frame(`Lay out the document on a page of width ${width}.`, 0, { flat: "(document)" });
    step += 1;

    const stack: Command[] = [{ indent: 0, mode: "break", doc: document }];
    while (stack.length > 0) {
        const command = stack.pop() as Command;
        const doc = command.doc;
        mode = command.mode;

        if (doc.kind === "group") {
            yield frame(`Pop a group at column ${column}.`, 1, { indent: command.indent });
            step += 1;
            const flat: Command = { indent: command.indent, mode: "flat", doc: doc.doc };
            lastFits = fits(width - column, [...stack, flat]);
            groups += 1;
            yield frame(
                `The flattened group ${lastFits ? "fits" : "does not fit"} in ${width - column} column(s).`,
                2,
                { indent: command.indent, fits: lastFits },
            );
            step += 1;
            stack.push({ indent: command.indent, mode: lastFits ? "flat" : "break", doc: doc.doc });
            continue;
        }

        switch (doc.kind) {
            case "text": {
                output += doc.text;
                column += doc.text.length;
                yield frame(`Write ${JSON.stringify(doc.text)}; column is now ${column}.`, 6);
                step += 1;
                break;
            }
            case "line": {
                if (command.mode === "flat") {
                    output += " ";
                    column += 1;
                    yield frame(`Flat line becomes a space; column is now ${column}.`, 5, {
                        rendered: " ",
                    });
                } else {
                    output += `\n${" ".repeat(command.indent)}`;
                    column = command.indent;
                    yield frame(`Break line becomes a newline and ${command.indent} space(s).`, 5, {
                        rendered: "\n",
                    });
                }
                step += 1;
                break;
            }
            case "nest": {
                stack.push({
                    indent: command.indent + doc.indent,
                    mode: command.mode,
                    doc: doc.doc,
                });
                yield frame(
                    `Nest the next document by ${doc.indent}, for indent ${command.indent + doc.indent}.`,
                    4,
                    {
                        indent: command.indent + doc.indent,
                    },
                );
                step += 1;
                break;
            }
            case "concat": {
                stack.push({ indent: command.indent, mode: command.mode, doc: doc.right });
                stack.push({ indent: command.indent, mode: command.mode, doc: doc.left });
                yield frame(
                    "Push the right part, then the left part, so the left renders first.",
                    3,
                );
                step += 1;
                break;
            }
        }
    }

    yield frame(`Done: ${output.split("\n").length} line(s) within width ${width}.`, 7, {
        lines: output.split("\n").length,
    });
}

const module: AlgorithmModule = {
    id: "wadler-pretty-printer",
    name: "Wadler Pretty Printer",
    category: "string",
    complexity: { time: "O(n · w)", space: "O(n)" },
    defaultInput: {
        width: 40,
        value: {
            name: "opencode",
            tags: ["algorithms", "visualization", "string"],
            nested: { a: 1, b: [2, 3] },
        },
    },
    visualType: "text",
    run,
    pseudocode: [
        "start with the document and the page width",
        "pop the next command (indent, mode, document)",
        "group: test whether the flattened document fits the rest of the line",
        "concat: push the right part, then the left part",
        "nest: push the document with a deeper indent",
        "line: write a space in flat mode, or a newline and indent in break mode",
        "text: write it and advance the column",
        "done: return the rendered text",
    ],
    education: {
        intuition:
            "Formatting nested data is a balance: put everything on one line if it fits, otherwise break at the natural points and indent the continuation. A pretty printer encodes that choice with groups. Each group is tried flat first; if its flat form fits the remaining width, it stays flat, and otherwise its line breaks become newlines.",
        invariants: [
            "The rendered text is a layout of the original document: every text node appears in order.",
            "A group is flattened only when its flat form fits the remaining columns.",
            "Indentation of a continuation line equals the nesting level accumulated on the stack.",
        ],
        correctness:
            "The command stack is a work list of exactly the document nodes still to render, and each pop performs the step its node specifies. The fits function simulates the flat rendering of the group plus everything queued after it and stops at the first forced newline, so the decision matches the definition of fitting. Because every node is pushed and popped a bounded number of times, the loop terminates with the complete rendering.",
        complexityRationale:
            "Each node enters the stack once, and a fits check walks at most the nodes of one line, bounded by the page width plus the group size, giving O(n·w) time. The stack and output hold O(n) items.",
        uses: [
            "Formatting source code, JSON, and configuration files",
            "Pretty-printing ASTs and query plans",
            "Width-aware terminal and document output",
        ],
        references: [
            "Wadler, A Prettier Printer, in The Fun of Programming, 2003",
            "Oppen, Prettyprinting, ACM Transactions on Programming Languages and Systems, 1980",
        ],
        workedExample:
            'At width 40 the array ["algorithms", "visualization", "string"] does not fit flat inside its parent, so its group breaks: the opening bracket stays, each element moves to an indented line, and the closing bracket returns to the parent indent.',
    },
};

export default module;
