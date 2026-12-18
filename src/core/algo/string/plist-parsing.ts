/**
 * plist-parsing.ts - Parse old-style (NeXTSTEP) ASCII property lists.
 *
 * The grammar is small: dictionaries `{ key = value; ... }`, arrays
 * `( value, ... )`, quoted strings, unquoted words, and hexadecimal data
 * `<48656c6c6f>`, with `//` line comments and block comments. A tokenizer feeds
 * a recursive-descent parser that keeps an explicit stack of open containers.
 *
 *   Time:  O(n) for n input characters
 *   Space: O(depth) for the container stack
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type PlistValue = string | { data: string } | PlistValue[] | { [key: string]: PlistValue };

type TokenType =
    | "open-dict"
    | "close-dict"
    | "open-array"
    | "close-array"
    | "equals"
    | "semicolon"
    | "comma"
    | "string"
    | "data";

interface Token {
    type: TokenType;
    text: string;
    value: string;
}

const PUNCTUATION: Record<string, TokenType> = {
    "{": "open-dict",
    "}": "close-dict",
    "(": "open-array",
    ")": "close-array",
    "=": "equals",
    ";": "semicolon",
    ",": "comma",
};

function tokenize(source: string): Token[] {
    const tokens: Token[] = [];
    let index = 0;
    while (index < source.length) {
        const ch = source[index] as string;
        if (/\s/.test(ch)) {
            index += 1;
            continue;
        }
        if (ch === "/" && source[index + 1] === "/") {
            while (index < source.length && source[index] !== "\n") index += 1;
            continue;
        }
        if (ch === "/" && source[index + 1] === "*") {
            index += 2;
            while (index < source.length && !(source[index] === "*" && source[index + 1] === "/"))
                index += 1;
            index += 2;
            continue;
        }
        const punctuation = PUNCTUATION[ch];
        if (punctuation) {
            tokens.push({ type: punctuation, text: ch, value: ch });
            index += 1;
            continue;
        }
        if (ch === '"') {
            index += 1;
            let value = "";
            while (index < source.length && source[index] !== '"') {
                const current = source[index] as string;
                if (current === "\\") {
                    const next = source[index + 1];
                    if (next === "n") value += "\n";
                    else if (next === "t") value += "\t";
                    else if (next === "r") value += "\r";
                    else value += next ?? "";
                    index += 2;
                } else {
                    value += current;
                    index += 1;
                }
            }
            index += 1;
            tokens.push({ type: "string", text: `"${value}"`, value });
            continue;
        }
        if (ch === "<") {
            index += 1;
            let value = "";
            while (index < source.length && source[index] !== ">") {
                const current = source[index] as string;
                if (/[0-9A-Fa-f]/.test(current)) value += current;
                index += 1;
            }
            index += 1;
            tokens.push({ type: "data", text: `<${value}>`, value });
            continue;
        }
        let word = "";
        while (index < source.length) {
            const current = source[index] as string;
            if (
                /\s/.test(current) ||
                PUNCTUATION[current] ||
                current === '"' ||
                current === "<" ||
                current === ">"
            )
                break;
            word += current;
            index += 1;
        }
        if (word.length === 0) {
            index += 1;
            continue;
        }
        tokens.push({ type: "string", text: word, value: word });
    }
    return tokens;
}

function cell(
    row: number,
    col: number,
    label: string,
    value: string,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text =
        typeof task.text === "string" && task.text.length > 0
            ? task.text
            : [
                  "{",
                  '  name = "Ada";',
                  '  tags = ( math, "first programmer" );',
                  "  data = <48656c6c6f>;",
                  "  nested = { ok = YES; count = 3; };",
                  "}",
              ].join("\n");

    const tokens = tokenize(text);
    const stack: string[] = [];
    let position = 0;
    let step = 0;
    let latest = "";
    let error = false;
    let root: PlistValue = [];

    const peek = (): Token | undefined => tokens[position];
    const advance = (): Token | undefined => {
        const token = tokens[position];
        position += 1;
        return token;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = tokens
            .slice(0, 80)
            .map((token, index) =>
                cell(
                    0,
                    index,
                    token.text.slice(0, 12),
                    token.value.slice(0, 12),
                    index < position ? "sorted" : index === position ? "active" : "idle",
                ),
            );
        stack.forEach((summary, depth) =>
            entities.push(
                cell(
                    depth + 1,
                    0,
                    `${depth}: ${summary}`,
                    summary,
                    codeLineNumber === 5 ? "comparing" : "sorted",
                ),
            ),
        );
        entities.push(
            cell(
                stack.length + 1,
                0,
                `last: ${latest.slice(0, 20)}`,
                latest.slice(0, 20),
                "highlight",
            ),
        );
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                tokenIndex: position,
                tokenCount: tokens.length,
                stackDepth: stack.length,
                stack: stack.slice(),
                latest,
                error,
                ...meta,
            },
        };
    };

    function* parseValue(depth: number): Generator<VisualFrame, PlistValue, unknown> {
        const token = peek();
        if (!token) return "";
        if (depth > 100) {
            advance();
            return token.value;
        }
        if (token.type === "open-dict") return yield* parseDict(depth + 1);
        if (token.type === "open-array") return yield* parseArray(depth + 1);
        advance();
        const value: PlistValue = token.type === "data" ? { data: token.value } : token.value;
        latest = JSON.stringify(value);
        yield frame(`Read the scalar ${token.text}.`, 4);
        step += 1;
        return value;
    }

    function* parseDict(depth: number): Generator<VisualFrame, PlistValue, unknown> {
        advance();
        stack.push("dict");
        const dict: { [key: string]: PlistValue } = {};
        yield frame("The token opens a dictionary, so push one.", 1);
        step += 1;
        while (peek() && peek()?.type !== "close-dict") {
            const keyToken = advance();
            const key = keyToken?.value ?? "";
            yield frame(`Read the key "${key}" and expect '='.`, 2);
            step += 1;
            if (peek()?.type === "equals") advance();
            dict[key] = yield* parseValue(depth);
            if (peek()?.type === "semicolon") advance();
        }
        if (peek()?.type === "close-dict") advance();
        else error = true;
        stack.pop();
        latest = JSON.stringify(dict).slice(0, 40);
        yield frame("Close the dictionary and attach it to its parent.", 5);
        step += 1;
        return dict;
    }

    function* parseArray(depth: number): Generator<VisualFrame, PlistValue, unknown> {
        advance();
        stack.push("array");
        const array: PlistValue[] = [];
        yield frame("The token opens an array, so push one.", 3);
        step += 1;
        while (peek() && peek()?.type !== "close-array") {
            array.push(yield* parseValue(depth));
            if (peek()?.type === "comma") advance();
        }
        if (peek()?.type === "close-array") advance();
        else error = true;
        stack.pop();
        latest = JSON.stringify(array).slice(0, 40);
        yield frame("Close the array and attach it to its parent.", 5);
        step += 1;
        return array;
    }

    yield frame("Skip whitespace and comments, then read the token stream.", 0);
    step += 1;

    const values: PlistValue[] = [];
    while (position < tokens.length) {
        values.push(yield* parseValue(0));
        yield frame("Repeat while tokens remain.", 6);
        step += 1;
    }
    root = values.length === 1 ? (values[0] as PlistValue) : values;

    yield {
        stepNumber: step,
        entities: [
            cell(
                0,
                0,
                `root: ${JSON.stringify(root).slice(0, 40)}`,
                JSON.stringify(root).slice(0, 40),
                "sorted",
            ),
        ],
        edges: [],
        description: error
            ? "Done with warnings: an unclosed container was closed at the end of the input."
            : "Done: the tokens form a single property-list value.",
        codeLineNumber: 7,
        layout: "grid",
        meta: { result: root, error, tokenCount: tokens.length },
    };
}

const module: AlgorithmModule = {
    id: "plist-parsing",
    name: "ASCII Property List Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(depth)" },
    defaultInput: {
        text: [
            "{",
            '  name = "Ada";',
            '  tags = ( math, "first programmer" );',
            "  data = <48656c6c6f>;",
            "  nested = { ok = YES; count = 3; };",
            "}",
        ].join("\n"),
    },
    visualType: "grid",
    run,
    pseudocode: [
        "skip whitespace and comments, then read the next token",
        "if the token opens a dictionary, push a new dictionary",
        "if it is a key, remember it and expect '='",
        "if it opens an array, push a new array",
        "if it is a scalar, convert it and add it to the top container",
        "if it closes a container, pop it and attach it to its parent",
        "repeat until the input is exhausted",
        "done: return the root value",
    ],
    education: {
        intuition:
            "Old-style property lists are a tiny, fully parenthesized data language: braces for dictionaries, parentheses for arrays, a quoted or bare word for every leaf, and angle brackets for raw bytes. Because every construct is delimited, a recursive-descent parser can decide what to do from the single next token and a stack that records which containers are open.",
        invariants: [
            "The stack lists exactly the containers that have been opened but not yet closed.",
            "Every consumed token contributes to the value on top of the stack, or opens or closes that container.",
            "The position only moves forward, so the parser always makes progress toward the end of the input.",
        ],
        correctness:
            "Structural induction over the token stream shows that parseValue returns the value encoded by the tokens it consumes: an opening brace is delegated to parseDict, which consumes keys, values, and the matching close; the array and scalar cases are analogous. Since each recursion consumes exactly the tokens of one value and the stack mirrors the nesting, the value returned at the top level is the value encoded by the whole document.",
        complexityRationale:
            "Tokenizing scans each character once and the parser consumes each token once, so the total work is linear in the input size. The only auxiliary storage is the stack of open containers and the tokens, both bounded by the input length.",
        uses: [
            "Reading legacy Apple configuration and metadata files",
            "Teaching recursive-descent parsing on a complete small grammar",
            "Bridging classic NeXTSTEP tooling with modern serialization formats",
        ],
        references: [
            "Apple, Property List Programming Guide, on the old-style ASCII format",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, on recursive-descent parsing",
        ],
        workedExample:
            'For `{ name = "Ada"; tags = ( math ); }` the token stream is `{`, `name`, `=`, `"Ada"`, `;`, `tags`, `=`, `(`, `math`, `)`, `;`, `}`. The parser pushes a dictionary, stores `name` with the string Ada, pushes an array for tags and stores math inside it, pops it, then pops the dictionary, giving `{ name: "Ada", tags: ["math"] }`.',
    },
};

export default module;
