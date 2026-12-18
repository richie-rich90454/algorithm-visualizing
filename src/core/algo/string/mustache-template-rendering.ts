/**
 * mustache-template-rendering.ts - A small Mustache template engine.
 *
 * Mustache mixes literal text with tags. `{{name}}` inserts a value,
 * `{{{name}}}` inserts it without escaping, `{{#items}}...{{/items}}` repeats a
 * block for every item of a list (or renders it once for a truthy value), and
 * `{{^items}}...{{/items}}` renders only when the value is empty. A stack of
 * matching tags turns the flat template into a tree that is rendered with the
 * current context.
 *
 * Time:  O(template + output)
 * Space: O(template)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type TokenKind = "text" | "var" | "raw" | "section" | "inverted" | "close";

interface Token {
    kind: TokenKind;
    value: string;
    at: number;
}

/** Split a template into text and tag tokens. */
function tokenize(template: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < template.length) {
        const open = template.indexOf("{{", i);
        if (open < 0) {
            tokens.push({ kind: "text", value: template.slice(i), at: i });
            break;
        }
        if (open > i) {
            tokens.push({ kind: "text", value: template.slice(i, open), at: i });
        }
        if (template.startsWith("{{{", open)) {
            const close = template.indexOf("}}}", open + 3);
            const end = close < 0 ? template.length : close;
            tokens.push({ kind: "raw", value: template.slice(open + 3, end).trim(), at: open });
            i = close < 0 ? template.length : close + 3;
        } else {
            const close = template.indexOf("}}", open + 2);
            const end = close < 0 ? template.length : close;
            const inner = template.slice(open + 2, end).trim();
            const kind: TokenKind = inner.startsWith("#")
                ? "section"
                : inner.startsWith("^")
                  ? "inverted"
                  : inner.startsWith("/")
                    ? "close"
                    : "var";
            tokens.push({ kind, value: inner.replace(/^[#^/]/, "").trim(), at: open });
            i = close < 0 ? template.length : close + 2;
        }
    }
    return tokens;
}

/** Resolve a key against the context stack, innermost first; "." is the top. */
function lookup(stack: unknown[], key: string): unknown {
    if (key === ".") {
        return stack[stack.length - 1];
    }
    for (let i = stack.length - 1; i >= 0; i -= 1) {
        const context = stack[i];
        if (context !== null && typeof context === "object" && !Array.isArray(context)) {
            const value = (context as Record<string, unknown>)[key];
            if (value !== undefined) {
                return value;
            }
        }
    }
    return undefined;
}

/** Mustache treats missing, false, and empty collections as empty. */
function isEmpty(value: unknown): boolean {
    if (value === undefined || value === null || value === false) {
        return true;
    }
    if (Array.isArray(value)) {
        return value.length === 0;
    }
    if (typeof value === "string") {
        return value.length === 0;
    }
    return false;
}

/** Insert a value into the output. */
function toText(value: unknown): string {
    if (value === undefined || value === null) {
        return "";
    }
    if (Array.isArray(value)) {
        return value.map(toText).join("");
    }
    return String(value);
}

/** HTML-escape a value inserted by a {{name}} tag. */
function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/** The Mustache renderer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { template?: string; data?: Record<string, unknown> } | null) ?? {};
    const template =
        typeof task.template === "string"
            ? task.template
            : "Hello {{name}}! {{#items}}[{{.}}]{{/items}}{{^items}}none{{/items}}";
    const data = task.data ?? { name: "Ada", items: ["x", "y"] };

    const tokens = tokenize(template);
    const match = new Map<number, number>();
    const stack: number[] = [];
    tokens.forEach((token, index) => {
        if (token.kind === "section" || token.kind === "inverted") {
            stack.push(index);
        } else if (token.kind === "close") {
            const open = stack.pop();
            if (open !== undefined) {
                match.set(open, index);
                match.set(index, open);
            }
        }
    });

    let step = 0;
    let cursor = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        output: string,
        depth: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = template.split("").map((char, index) => {
            const state: EntityState =
                index === cursor ? "comparing" : index < cursor ? "visited" : "unvisited";
            return {
                id: `char-${index}`,
                type: "character",
                label: char,
                value: char,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, char },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { cursor, depth, output, outputLength: output.length, ...extra },
        };
    };

    yield frame(0, "Tokenize the template into text and tag tokens.", "", 0, {
        tokens: tokens.length,
    });

    function* renderRange(
        lo: number,
        hi: number,
        stack: unknown[],
        depth: number,
    ): Generator<VisualFrame, string, unknown> {
        let out = "";
        let i = lo;
        while (i < hi) {
            const token = tokens[i];
            if (!token) {
                i += 1;
                continue;
            }
            cursor = token.at;
            if (token.kind === "text") {
                out += token.value;
                yield frame(1, `Emit text ${JSON.stringify(token.value)}.`, out, depth);
            } else if (token.kind === "var" || token.kind === "raw") {
                const value = toText(lookup(stack, token.value));
                out += token.kind === "var" ? escapeHtml(value) : value;
                yield frame(
                    2,
                    `Substitute {{${token.value}}} with ${JSON.stringify(value)}.`,
                    out,
                    depth,
                );
            } else if (token.kind === "section" || token.kind === "inverted") {
                const value = lookup(stack, token.value);
                const close = match.get(i) ?? hi;
                if (token.kind === "section") {
                    if (Array.isArray(value)) {
                        yield frame(
                            3,
                            `Section ${token.value} repeats ${value.length} time(s).`,
                            out,
                            depth,
                        );
                        for (const item of value) {
                            out += yield* renderRange(i + 1, close, [...stack, item], depth + 1);
                        }
                    } else if (!isEmpty(value)) {
                        yield frame(
                            3,
                            `Section ${token.value} is truthy, so render its body once.`,
                            out,
                            depth,
                        );
                        out += yield* renderRange(i + 1, close, [...stack, value], depth + 1);
                    } else {
                        yield frame(
                            3,
                            `Section ${token.value} is empty, so skip its body.`,
                            out,
                            depth,
                        );
                    }
                } else if (isEmpty(value)) {
                    yield frame(
                        4,
                        `Inverted section ${token.value} is empty, so render its body.`,
                        out,
                        depth,
                    );
                    out += yield* renderRange(i + 1, close, stack, depth + 1);
                } else {
                    yield frame(
                        4,
                        `Inverted section ${token.value} is non-empty, so skip its body.`,
                        out,
                        depth,
                    );
                }
                yield frame(5, `Close section ${token.value}.`, out, depth);
                i = close + 1;
                continue;
            }
            i += 1;
        }
        return out;
    }

    const rendered = yield* renderRange(0, tokens.length, [data], 0);
    cursor = template.length;
    yield frame(
        6,
        `Done: rendered ${rendered.length} character(s): ${JSON.stringify(rendered)}.`,
        rendered,
        0,
        { final: true },
    );
}

/** The Mustache template module. */
const module: AlgorithmModule = {
    id: "mustache-template-rendering",
    name: "Mustache Template Rendering",
    category: "string",
    complexity: { time: "O(template + output)", space: "O(template)" },
    defaultInput: {
        template: "Hello {{name}}! {{#items}}[{{.}}]{{/items}}{{^items}}none{{/items}}",
        data: { name: "Ada", items: ["x", "y"] },
    },
    visualType: "text",
    run,
    pseudocode: [
        "split the template into text and tag tokens",
        "emit text tokens verbatim",
        "replace a variable tag with its value from the context",
        "render a section body once per item when its value is a non-empty list",
        "render an inverted section body when its value is empty",
        "on a closing tag, return to the matching section",
        "done: report the rendered output",
    ],
    education: {
        intuition:
            "Mustache is a tree of regions hidden inside a flat string. Tags either insert a value or open and close a region, and regions can repeat with a new context for each item. Matching each opening tag with its closing tag ahead of time lets the renderer recurse into a region with the right slice of tokens and the right context.",
        invariants: [
            "Every opening section has exactly one matching closing tag.",
            "The output accumulated so far is the rendering of the tokens already visited.",
            "The context used inside a section is the section value, or the outer context for an inverted section.",
        ],
        correctness:
            "Text tokens append themselves, variable tokens append their lookup, and section tokens recurse over exactly their matched body with the value that governs it. By induction over the token tree, the accumulated string equals the Mustache rendering of the template against the data.",
        complexityRationale:
            "Tokenizing scans the template once, matching is linear in the token count, and rendering visits each token once per repetition. The output grows by the inserted values, so total time is proportional to template plus output, and space is the token list.",
        uses: [
            "Server-side HTML email and page templates",
            "Configuration and code generation from data",
            "Logic-light templating in documentation tools",
        ],
        references: [
            "Mustache, Logic-less templates specification, mustache.github.io",
            "Niederman, Mustache manual and implementations",
        ],
        workedExample:
            "With template Hello {{name}}! and data { name: Ada }, the text token Hello is emitted, the variable tag looks up Ada, and the final text token ! is emitted, producing Hello Ada!.",
    },
};

export default module;
