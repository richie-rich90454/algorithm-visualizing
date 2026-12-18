/**
 * sql-tokenizer.ts – SQL Tokenizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A SQL statement is turned into a flat list of tokens by scanning left to
 * right. At every position the scanner recognizes the longest token that can
 * start there: a quoted string, a number, a word (keyword or identifier), or
 * an operator. Whitespace and comments produce no token at all.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character is consumed or skipped once
 *   Space: O(n) for the token list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The SQL text is drawn as character boxes.
 *   - Characters before the cursor are GREEN (sorted).
 *   - The token being read is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Keywords are recognized case-insensitively.
 *   - A doubled quote inside a string literal is an escaped quote, so
 *     'O''Brien' is one token.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One lexical token with its source span. */
interface Token {
    type: string;
    text: string;
    start: number;
    end: number;
}

/** Reserved words that are reported as keywords rather than identifiers. */
const KEYWORDS = new Set([
    "SELECT",
    "FROM",
    "WHERE",
    "AND",
    "OR",
    "NOT",
    "INSERT",
    "INTO",
    "VALUES",
    "UPDATE",
    "SET",
    "DELETE",
    "JOIN",
    "ON",
    "GROUP",
    "BY",
    "ORDER",
    "HAVING",
    "LIMIT",
    "OFFSET",
    "AS",
    "NULL",
    "IS",
    "IN",
    "LIKE",
    "BETWEEN",
    "DISTINCT",
    "UNION",
    "ALL",
    "CREATE",
    "TABLE",
    "PRIMARY",
    "KEY",
    "ASC",
    "DESC",
]);

/** Multi-character operators, longest first so maximal munch works. */
const OPERATORS = [
    "<=",
    ">=",
    "<>",
    "!=",
    "||",
    "::",
    "=",
    "<",
    ">",
    "+",
    "-",
    "*",
    "/",
    "%",
    ",",
    "(",
    ")",
    ";",
    ".",
];

function isSpace(ch: string): boolean {
    return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

function isDigit(ch: string): boolean {
    return ch >= "0" && ch <= "9";
}

function isWordStart(ch: string): boolean {
    return (ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_";
}

function isWordPart(ch: string): boolean {
    return isWordStart(ch) || isDigit(ch);
}

/**
 * Build the character entities for the current cursor position.
 *
 * @param text The full SQL text.
 * @param from First character of the active span.
 * @param to One past the last character of the active span.
 * @param done When true every character is painted as consumed.
 */
function makeView(text: string, from: number, to: number, done: boolean): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (done || index < from) state = "sorted";
        else if (index >= from && index < to) state = "comparing";
        return { ...char, state };
    });
}

/**
 * The SQL tokenizer generator.
 *
 * @param input `{ sql }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sql?: string } | null) ?? {};
    const sql =
        typeof task.sql === "string"
            ? task.sql
            : "SELECT id, name FROM users WHERE age >= 18 AND name <> 'O''Brien' -- adults";

    const tokens: Token[] = [];
    let pos = 0;
    let step = 0;

    const frame = (
        from: number,
        to: number,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeView(sql, from, to, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { position: pos, tokens: tokens.map((token) => `${token.type}:${token.text}`) },
    });

    yield frame(0, 0, "Start at position 0 with an empty token list.", 0);
    step += 1;

    while (pos < sql.length) {
        const skipStart = pos;
        while (pos < sql.length) {
            if (isSpace(sql[pos] ?? "")) {
                pos += 1;
            } else if (sql.startsWith("--", pos)) {
                const newline = sql.indexOf("\n", pos);
                pos = newline === -1 ? sql.length : newline + 1;
            } else if (sql.startsWith("/*", pos)) {
                const close = sql.indexOf("*/", pos + 2);
                pos = close === -1 ? sql.length : close + 2;
            } else {
                break;
            }
        }
        yield frame(
            skipStart,
            pos,
            pos > skipStart
                ? `Skip whitespace or a comment up to position ${pos}.`
                : `Nothing to skip at position ${pos}.`,
            4,
        );
        step += 1;
        if (pos >= sql.length) break;

        const ch = sql[pos] ?? "";
        let token: Token;

        if (ch === "'") {
            let end = pos + 1;
            while (end < sql.length) {
                if (sql[end] === "'") {
                    if (sql[end + 1] === "'") end += 2;
                    else {
                        end += 1;
                        break;
                    }
                } else {
                    end += 1;
                }
            }
            token = { type: "string", text: sql.slice(pos, end), start: pos, end };
            yield frame(pos, end, `Read the string literal ${token.text}.`, 1);
            step += 1;
        } else if (isDigit(ch)) {
            // At most one decimal point, and only when digits follow it, so a
            // trailing or doubled dot stays a separate operator token.
            let end = pos + 1;
            while (end < sql.length && isDigit(sql[end] ?? "")) end += 1;
            if (sql[end] === "." && isDigit(sql[end + 1] ?? "")) {
                end += 1;
                while (end < sql.length && isDigit(sql[end] ?? "")) end += 1;
            }
            token = { type: "number", text: sql.slice(pos, end), start: pos, end };
            yield frame(pos, end, `Read the number ${token.text}.`, 2);
            step += 1;
        } else if (isWordStart(ch)) {
            let end = pos + 1;
            while (end < sql.length && isWordPart(sql[end] ?? "")) end += 1;
            const text = sql.slice(pos, end);
            const type = KEYWORDS.has(text.toUpperCase()) ? "keyword" : "identifier";
            token = { type, text, start: pos, end };
            yield frame(pos, end, `Read "${text}" as ${type}.`, 3);
            step += 1;
        } else {
            const match = OPERATORS.find((op) => sql.startsWith(op, pos));
            const text = match ?? ch;
            const end = pos + text.length;
            token = { type: "operator", text, start: pos, end };
            yield frame(pos, end, `Read the operator or punctuation "${text}".`, 6);
            step += 1;
        }

        tokens.push(token);
        pos = token.end;
        yield frame(
            token.start,
            token.end,
            `Append ${token.type} "${token.text}" – ${tokens.length} token(s) so far.`,
            5,
        );
        step += 1;
        yield frame(token.start, token.end, `Advance the cursor to position ${pos}.`, 7);
        step += 1;
    }

    yield frame(pos, pos, `Done: ${tokens.length} token(s).`, 8, true);
}

/** The SQL tokenizer module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A SQL tokenizer is a maximal-munch scanner. At each position it tries the token patterns that can start there, takes the longest one, and repeats from the end of what it consumed. Words are looked up in a keyword table so SELECT becomes a keyword while users stays an identifier.",
        invariants: [
            "Everything before the cursor has already become a complete token or was skipped as whitespace or a comment.",
            "The cursor only moves forward, so no character is read twice.",
            "Every emitted token is a contiguous, non-empty slice of the input.",
        ],
        correctness:
            "The scanner chooses the longest valid token at the cursor, which is exactly how SQL lexing is defined. Quoted strings are consumed with doubled quotes treated as escapes, so a quote inside a literal cannot end it early. Whitespace and comments match no token rule, so they are skipped, and the loop ends when the cursor reaches the end of the input.",
        complexityRationale:
            "Each iteration consumes at least one character, and the inner reads only advance over characters that become part of the token or the skipped span. The total work is therefore linear in the input length. The token list holds at most one entry per character, which gives linear space.",
        uses: [
            "Syntax highlighting and editor tooling for SQL",
            "The first stage of a SQL parser or query formatter",
            "Static analysis, linting, and query rewriting",
        ],
        references: [
            "ISO/IEC 9075-1: Information technology – Database languages – SQL – Part 1: Framework",
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 3 (lexical analysis)",
        ],
        workedExample:
            "SELECT age >= 18 scans as keyword SELECT, identifier age, operator >=, and number 18. A trailing -- note is skipped because a double dash starts a comment that runs to the end of the line.",
    },
    id: "sql-tokenizer",
    name: "SQL Tokenizer",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        sql: "SELECT id, name FROM users WHERE age >= 18 AND name <> 'O''Brien' -- adults",
    },
    visualType: "text",
    run,
    pseudocode: [
        "start at position 0 with an empty token list",
        "if the next character is a quote, read a string literal with '' escapes",
        "else if it is a digit, read a number",
        "else if it is a letter or underscore, read a word and classify it as keyword or identifier",
        "skip whitespace and comments",
        "append the token to the list",
        "else read the longest matching operator or punctuation",
        "advance the cursor and repeat while text remains",
        "done: return the tokens",
    ],
};

export default module;
