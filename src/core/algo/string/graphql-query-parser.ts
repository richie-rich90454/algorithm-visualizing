/**
 * graphql-query-parser.ts – GraphQL Query Parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A GraphQL document is tokenized and then parsed by recursive descent. A
 * selection set is a brace-delimited list of fields; every field may carry
 * arguments in parentheses and a nested selection set of its own. The parser
 * mirrors that grammar directly with one function per construct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every token is read once
 *   Space: O(d) recursion depth plus O(n) for the tokens
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The query text is drawn as character boxes.
 *   - The token under the parser is YELLOW (comparing).
 *   - Everything already consumed is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Commas are insignificant in GraphQL and are skipped by the tokenizer.
 *   - A field is appended to the tree before its children are parsed, so the
 *     recorded order is a pre-order walk of the document.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** A GraphQL token with its source span. */
interface Token {
    text: string;
    start: number;
    end: number;
    kind: string;
}

/** Operation keywords that introduce a definition instead of a field. */
const OPERATIONS = new Set(["query", "mutation", "subscription"]);

/** Split a GraphQL document into names, numbers, strings, and punctuation. */
function tokenize(source: string): Token[] {
    const tokens: Token[] = [];
    const punctuation = "{}():!$[]@";
    let i = 0;
    while (i < source.length) {
        const ch = source[i] ?? "";
        if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === ",") {
            i += 1;
            continue;
        }
        if (ch === "#") {
            while (i < source.length && source[i] !== "\n") i += 1;
            continue;
        }
        if (ch === '"') {
            const start = i;
            i += 1;
            while (i < source.length && source[i] !== '"') {
                if (source[i] === "\\") i += 1;
                i += 1;
            }
            if (i < source.length) i += 1;
            tokens.push({ text: source.slice(start, i), start, end: i, kind: "string" });
            continue;
        }
        if (/[A-Za-z_]/.test(ch)) {
            const start = i;
            while (i < source.length && /[A-Za-z0-9_]/.test(source[i] ?? "")) i += 1;
            tokens.push({ text: source.slice(start, i), start, end: i, kind: "name" });
            continue;
        }
        if (/[0-9-]/.test(ch)) {
            const start = i;
            while (i < source.length && /[0-9.eE+-]/.test(source[i] ?? "")) i += 1;
            tokens.push({ text: source.slice(start, i), start, end: i, kind: "number" });
            continue;
        }
        if (punctuation.includes(ch)) {
            tokens.push({ text: ch, start: i, end: i + 1, kind: "punct" });
            i += 1;
            continue;
        }
        i += 1;
    }
    return tokens;
}

/**
 * Build the character entities for the current token.
 *
 * @param source The full query text.
 * @param from First character of the active token.
 * @param to One past the last character of the active token.
 * @param done When true every character is painted as consumed.
 */
function makeView(source: string, from: number, to: number, done: boolean): VisualEntity[] {
    return makeCharacters(source).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (done || index < from) state = "sorted";
        else if (index >= from && index < to) state = "comparing";
        return { ...char, state };
    });
}

/**
 * The GraphQL parser generator.
 *
 * @param input `{ query }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { query?: string } | null) ?? {};
    const source =
        typeof task.query === "string"
            ? task.query
            : "query { user(id: 4) { name posts { title } } }";

    const tokens = tokenize(source);
    const fields: string[] = [];
    let pos = 0;
    let step = 0;
    let currentDepth = 0;

    const peek = (): Token | null => tokens[pos] ?? null;

    const frame = (
        token: Token | null,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => {
        const from = token ? token.start : source.length;
        const to = token ? token.end : source.length;
        return {
            stepNumber: step++,
            entities: makeView(source, from, to, done),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                position: pos,
                token: token ? token.text : "",
                depth: currentDepth,
                fields: fields.slice(),
            },
        };
    };

    function* parseSelectionSet(depth: number): Generator<VisualFrame, void, unknown> {
        currentDepth = depth;
        const open = peek();
        if (!open || open.text !== "{") return;
        pos += 1;
        const first = peek();
        yield frame(
            first ?? open,
            `Parse the fields inside the selection set at depth ${depth}.`,
            4,
        );
        while (peek() && peek()?.text !== "}") {
            const before = pos;
            yield* parseField(depth);
            if (pos === before) pos += 1;
        }
        const close = peek();
        if (close && close.text === "}") {
            yield frame(close, `Close the selection set at depth ${depth}.`, 4);
            pos += 1;
        }
    }

    function* parseArguments(fieldName: string): Generator<VisualFrame, string[], unknown> {
        const collected: string[] = [];
        const open = peek();
        if (!open || open.text !== "(") return collected;
        yield frame(open, `Parse the arguments of "${fieldName}".`, 2);
        pos += 1;
        while (peek() && peek()?.text !== ")") {
            const name = peek();
            if (!name || name.kind !== "name") {
                pos += 1;
                continue;
            }
            pos += 1;
            if (peek()?.text === ":") pos += 1;
            const value = peek();
            if (value) {
                collected.push(`${name.text}: ${value.text}`);
                yield frame(value, `Read argument ${name.text} = ${value.text}.`, 2);
                pos += 1;
            }
        }
        const close = peek();
        if (close && close.text === ")") {
            yield frame(close, "Close the argument list.", 2);
            pos += 1;
        }
        return collected;
    }

    function* parseField(depth: number): Generator<VisualFrame, void, unknown> {
        currentDepth = depth;
        const name = peek();
        if (!name || name.kind !== "name") return;
        pos += 1;
        let args: string[] = [];
        if (peek()?.text === "(") {
            const before = pos;
            args = yield* parseArguments(name.text);
            if (pos === before) pos += 1;
        }
        const label = `${"  ".repeat(depth)}${name.text}`;
        fields.push(label);
        yield frame(
            name,
            `Append "${name.text}"${args.length > 0 ? ` with arguments ${args.join(", ")}` : ""} at depth ${depth}.`,
            3,
        );
        if (peek()?.text === "{") {
            yield frame(peek(), `"${name.text}" has a selection set; parse it.`, 3);
            yield* parseSelectionSet(depth + 1);
        }
    }

    yield frame(peek(), "Start at the first token with an empty document.", 0);

    while (peek()) {
        const token = peek();
        if (token && token.kind === "name" && OPERATIONS.has(token.text)) {
            pos += 1;
            yield frame(token, `Read the operation type "${token.text}".`, 1);
            if (peek()?.text === "(") {
                const before = pos;
                yield* parseArguments(token.text);
                if (pos === before) pos += 1;
            }
            if (peek()?.text === "{") yield* parseSelectionSet(0);
        } else {
            const before = pos;
            yield* parseField(0);
            if (pos === before) pos += 1;
        }
        yield frame(peek(), "Continue with the next definition.", 4);
    }

    yield frame(null, `Done: ${fields.length} field(s) in the document.`, 5, true);
}

/** The GraphQL query parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "GraphQL documents are nested brace structures. The parser reads a name, optionally an argument list, optionally a nested selection set, and then repeats. Because the grammar is so regular, one recursive function per construct is enough to walk it.",
        invariants: [
            "Every token before the cursor has been consumed by exactly one grammar rule.",
            "A field is appended to the tree exactly once, before its children are parsed.",
            "The recursion depth equals the number of enclosing selection sets.",
        ],
        correctness:
            "The parser follows the GraphQL grammar for operations, fields, arguments, and selection sets. Each rule consumes the tokens it recognizes and delegates nested structure to the matching rule, so by induction every complete selection set becomes a subtree. Commas carry no meaning and are dropped by the tokenizer, which does not change the parse.",
        complexityRationale:
            "Tokenization examines each character once. The parser advances the token cursor in every loop iteration, so it also touches each token a constant number of times. Recursion uses one stack frame per nesting level, and the token list and field list are linear in the input.",
        uses: [
            "Validating queries before they reach a GraphQL server",
            "Editor tooling such as completion and syntax highlighting",
            "Building a document tree for query analysis or rewriting",
        ],
        references: [
            "GraphQL Specification, October 2021 edition, section 2 (Language)",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 4 (syntax analysis)",
        ],
        workedExample:
            "query { user(id: 4) { name posts { title } } } parses the operation query, then the field user with argument id = 4, then a selection set containing name and posts, and posts contains title.",
    },
    id: "graphql-query-parser",
    name: "GraphQL Query Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(d + n)" },
    defaultInput: { query: "query { user(id: 4) { name posts { title } } }" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first token with an empty document",
        "read a name: an operation type or a field",
        "if '(' follows, parse arguments name: value until ')'",
        "append the field, then if '{' follows, parse its selection set",
        "on '}' close the set; repeat until tokens run out",
        "done: return the document",
    ],
};

export default module;
