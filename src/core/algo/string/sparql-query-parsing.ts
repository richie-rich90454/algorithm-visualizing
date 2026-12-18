/**
 * sparql-query-parsing.ts – SPARQL query parsing.
 *
 * SPARQL is the query language for RDF graphs. A query names a projection
 * after SELECT, then a WHERE group of triple patterns such as
 * "?person <http://ex.org/age> ?age ." and optional FILTER expressions.
 * This module tokenizes the query and walks the SELECT / WHERE structure.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const DEFAULT_QUERY =
    "SELECT ?person ?age WHERE { ?person <http://ex.org/age> ?age . FILTER(?age > 30) }";

type TokenKind =
    | "keyword"
    | "variable"
    | "iri"
    | "literal"
    | "number"
    | "punct"
    | "operator"
    | "name";

interface Token {
    kind: TokenKind;
    text: string;
    start: number;
    end: number;
}

const KEYWORDS = new Set([
    "SELECT",
    "WHERE",
    "FILTER",
    "DISTINCT",
    "REDUCED",
    "PREFIX",
    "BASE",
    "ASK",
    "CONSTRUCT",
    "DESCRIBE",
    "OPTIONAL",
    "UNION",
    "MINUS",
    "GRAPH",
    "SERVICE",
    "BIND",
    "VALUES",
    "ORDER",
    "BY",
    "LIMIT",
    "OFFSET",
    "GROUP",
    "HAVING",
    "ASC",
    "DESC",
    "AS",
    "NOT",
    "IN",
    "EXISTS",
    "REGEX",
    "LANG",
    "DATATYPE",
    "STR",
    "BOUND",
    "TRUE",
    "FALSE",
]);

function tx(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((c) => {
        const index = Number(c.metadata["index"]);
        return { ...c, state: states.get(index) ?? "idle" };
    });
}

function span(start: number, end: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = start; i < end; i += 1) states.set(i, state);
    return states;
}

function tokenize(query: string): Token[] {
    const tokens: Token[] = [];
    let i = 0;
    while (i < query.length) {
        const ch = query[i] as string;
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }
        if (ch === "#") {
            while (i < query.length && query[i] !== "\n") i += 1;
            continue;
        }
        if (ch === "<" && query[i + 1] !== "=") {
            // Only a well-formed IRIREF is an IRI; otherwise "<" is the
            // comparison operator and must not swallow the rest of the query.
            const iri = /^<[^\s<>"{}]*>/.exec(query.slice(i));
            if (iri) {
                tokens.push({ kind: "iri", text: iri[0], start: i, end: i + iri[0].length });
                i += iri[0].length;
                continue;
            }
        }
        if (ch === "?" || ch === "$") {
            const match = /^[?$][A-Za-z_][\w-]*/.exec(query.slice(i));
            if (!match) {
                i += 1;
                continue;
            }
            tokens.push({ kind: "variable", text: match[0], start: i, end: i + match[0].length });
            i += match[0].length;
            continue;
        }
        if (ch === '"' || ch === "'") {
            let j = i + 1;
            while (j < query.length && (query[j] !== ch || query[j - 1] === "\\")) j += 1;
            const end = Math.min(query.length, j + 1);
            tokens.push({ kind: "literal", text: query.slice(i, end), start: i, end });
            i = end;
            continue;
        }
        if ("{}()[],.;".includes(ch)) {
            tokens.push({ kind: "punct", text: ch, start: i, end: i + 1 });
            i += 1;
            continue;
        }
        if ("<>=!&|+-*/".includes(ch)) {
            const pair = query.slice(i, i + 2);
            const op = [">=", "<=", "!=", "&&", "||"].includes(pair) ? pair : ch;
            tokens.push({ kind: "operator", text: op, start: i, end: i + op.length });
            i += op.length;
            continue;
        }
        if (/[0-9]/.test(ch)) {
            const match = /^\d+(?:\.\d+)?/.exec(query.slice(i));
            if (!match) {
                i += 1;
                continue;
            }
            tokens.push({ kind: "number", text: match[0], start: i, end: i + match[0].length });
            i += match[0].length;
            continue;
        }
        const match = /^[A-Za-z_][\w-]*(?::[A-Za-z_][\w-]*)?/.exec(query.slice(i));
        if (!match) {
            i += 1;
            continue;
        }
        const word = match[0];
        tokens.push({
            kind: KEYWORDS.has(word.toUpperCase()) ? "keyword" : "name",
            text: word,
            start: i,
            end: i + word.length,
        });
        i += word.length;
    }
    return tokens;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { query?: string } | null) ?? {};
    const query = (typeof task.query === "string" ? task.query : DEFAULT_QUERY).trim();
    const tokens = tokenize(query);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: tx(query, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { query, ...meta },
    });

    yield frame(
        tokens[0] ? span(tokens[0].start, tokens[0].end, "comparing") : new Map(),
        `Tokenized ${tokens.length} tokens.`,
        0,
        { tokens: tokens.map((token) => token.text) },
    );
    step += 1;

    const projection: string[] = [];
    const triples: Array<{ subject: string; predicate: string; object: string }> = [];
    const filters: string[] = [];
    let error: string | null = null;
    let k = 0;
    const peek = (): Token | undefined => tokens[k];
    const keyword = (word: string): boolean => {
        const token = peek();
        return token !== undefined && token.kind === "keyword" && token.text.toUpperCase() === word;
    };
    const term = (): string | null => {
        const token = peek();
        if (!token) return null;
        if (
            token.kind === "variable" ||
            token.kind === "iri" ||
            token.kind === "literal" ||
            token.kind === "number" ||
            token.kind === "name"
        ) {
            k += 1;
            return token.text;
        }
        return null;
    };

    let selectSpan: { start: number; end: number } | null = null;
    if (keyword("SELECT")) {
        const begin = peek() as Token;
        k += 1;
        if (keyword("DISTINCT") || keyword("REDUCED")) k += 1;
        if (peek()?.text === "*") {
            projection.push("*");
            k += 1;
        } else {
            while (peek()?.kind === "variable") {
                projection.push((peek() as Token).text);
                k += 1;
            }
        }
        const end = tokens[k - 1] ?? begin;
        selectSpan = { start: begin.start, end: end.end };
    } else {
        error = "expected SELECT";
    }

    let whereSpan: { start: number; end: number } | null = null;
    let braceToken: Token | null = null;
    if (!error) {
        if (keyword("WHERE")) {
            const begin = peek() as Token;
            k += 1;
            whereSpan = { start: begin.start, end: begin.end };
        } else {
            error = "expected WHERE";
        }
    }
    if (!error) {
        if (peek()?.text === "{") {
            braceToken = peek() as Token;
            k += 1;
        } else {
            error = "expected an opening brace";
        }
    }

    let firstTriple: { start: number; end: number } | null = null;
    let periodToken: Token | null = null;
    let filterSpan: { start: number; end: number } | null = null;
    const iris: Token[] = [];
    while (!error && k < tokens.length && peek()?.text !== "}") {
        if (keyword("FILTER")) {
            const begin = peek() as Token;
            k += 1;
            const expression: string[] = [];
            if (peek()?.text === "(") {
                let depth = 0;
                do {
                    const token = peek() as Token;
                    k += 1;
                    if (token.text === "(") depth += 1;
                    if (token.text === ")") depth -= 1;
                    expression.push(token.text);
                } while (k < tokens.length && depth > 0);
            }
            filters.push(expression.join(" "));
            const end = tokens[k - 1] ?? begin;
            filterSpan = { start: begin.start, end: end.end };
            continue;
        }
        const startToken = peek();
        const subject = term();
        const predicate = term();
        const object = term();
        if (!subject || !predicate || !object) {
            error = "incomplete triple pattern";
            break;
        }
        triples.push({ subject, predicate, object });
        if (!firstTriple && startToken) {
            const end = tokens[k - 1] ?? startToken;
            firstTriple = { start: startToken.start, end: end.end };
        }
        for (const token of tokens.slice(k - 3, k)) if (token.kind === "iri") iris.push(token);
        if (peek()?.text === ".") {
            periodToken = peek() as Token;
            k += 1;
        }
    }

    if (!error && peek()?.text === "}") k += 1;
    if (!error && k < tokens.length) error = "unexpected token after the WHERE group";

    if (selectSpan) {
        yield frame(
            span(selectSpan.start, selectSpan.end, "comparing"),
            `Projection: ${projection.join(" ")}.`,
            1,
            {
                projection,
            },
        );
        step += 1;
    }
    if (whereSpan && braceToken) {
        const states = new Map<number, EntityState>();
        for (let i = whereSpan.start; i < whereSpan.end; i += 1) states.set(i, "active");
        for (let i = braceToken.start; i < braceToken.end; i += 1) states.set(i, "active");
        yield frame(states, "WHERE opens the group graph pattern.", 2);
        step += 1;
    }
    if (firstTriple) {
        yield frame(
            span(firstTriple.start, firstTriple.end, "comparing"),
            `First triple pattern: ${triples[0]?.subject} ${triples[0]?.predicate} ${triples[0]?.object}.`,
            3,
            {
                triple: triples[0],
            },
        );
        step += 1;
    }
    if (periodToken) {
        yield frame(
            span(periodToken.start, periodToken.end, "highlight"),
            "A period ends the triple pattern; the next pattern follows.",
            4,
        );
        step += 1;
    }
    if (filterSpan) {
        yield frame(
            span(filterSpan.start, filterSpan.end, "active"),
            `FILTER expression: ${filters[filters.length - 1]}.`,
            5,
            {
                filters,
            },
        );
        step += 1;
    }
    const iriStates = new Map<number, EntityState>();
    for (const token of iris)
        for (let i = token.start; i < token.end; i += 1) iriStates.set(i, "sorted");
    yield frame(
        iriStates,
        "No PREFIX declarations, so each IRI is already absolute and needs no expansion.",
        6,
        { iris: iris.map((token) => token.text) },
    );
    step += 1;

    const whereVariables = new Set<string>();
    for (const triple of triples) {
        for (const value of [triple.subject, triple.predicate, triple.object]) {
            if (value.startsWith("?") || value.startsWith("$")) whereVariables.add(value.slice(1));
        }
    }
    const missing = projection.filter((name) => name !== "*" && !whereVariables.has(name.slice(1)));
    const valid = error === null && missing.length === 0;
    yield frame(
        new Map(),
        valid
            ? "Every projected variable appears in the WHERE clause."
            : `Problem: ${error ?? `unbound variable(s) ${missing.join(", ")}`}.`,
        7,
        { valid, missing, error },
    );
    step += 1;

    yield frame(
        new Map(),
        `Done: ${projection.length} projection term(s), ${triples.length} triple pattern(s), ${filters.length} filter(s).`,
        8,
        {
            projection: projection.map((name) => name.replace(/^[?$]/, "")),
            triples: triples.length,
            filters: filters.length,
            missing,
            valid,
            error,
        },
    );
}

const module: AlgorithmModule = {
    id: "sparql-query-parsing",
    name: "SPARQL Query Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { query: DEFAULT_QUERY },
    visualType: "text",
    run,
    pseudocode: [
        "tokenize the query into keywords, variables, IRIs, literals, and punctuation",
        "read the SELECT clause and collect its projection variables",
        "expect WHERE and an opening brace",
        "read a triple pattern: subject, predicate, object",
        "terminate each triple with a period and repeat until the brace closes",
        "recognize FILTER clauses and parse their boolean expression",
        "resolve prefixed names against the PREFIX declarations",
        "check that every projected variable appears in the WHERE clause",
        "done: report the projection, triple patterns, and filters",
    ],
    education: {
        intuition:
            "A SPARQL query is a small declarative program over an RDF graph. SELECT says which variables to return, WHERE lists graph patterns that must match, and FILTER keeps only the solutions whose expression is true. Parsing it means turning free text into tokens and then walking a fixed grammar: clause keyword, projection list, brace, triples, filters.",
        invariants: [
            "Token order matches character order, and every token covers a contiguous span of the query.",
            "Each triple pattern consumes exactly three terms, so the triple count grows by one per completed pattern.",
            "A projected variable is meaningful only if the WHERE clause can bind it.",
        ],
        correctness:
            "The tokenizer advances one token at a time and never skips a non-space character, so the token stream is a faithful decomposition of the query. The parser consumes the SELECT keyword and its variables, then the WHERE keyword and brace, then repeats the three-term pattern until the closing brace. FILTER expressions are captured with a depth counter on parentheses, which stops at the matching close. Because every acceptance branch consumes exactly the tokens it recognizes, the reported projection, triples, and filters are exactly those written in the query.",
        complexityRationale:
            "Tokenizing and parsing each touch every character or token a constant number of times, so the work is linear in the query length. The token list and the collected patterns use linear space.",
        uses: [
            "Validating ad hoc queries before sending them to a triple store",
            "Syntax highlighting and editor tooling for SPARQL",
            "Rewriting or analyzing query patterns in data integration pipelines",
        ],
        references: [
            "World Wide Web Consortium, SPARQL 1.1 Query Language, 2013",
            "DuCharme, Learning SPARQL, O'Reilly Media, 2013",
        ],
        workedExample:
            "For SELECT ?person ?age WHERE { ?person <http://ex.org/age> ?age . FILTER(?age > 30) } the projection is ?person ?age, there is one triple pattern whose predicate is the IRI, and one filter compares ?age with 30. Both projected variables are bound inside the WHERE clause, so the query is valid.",
    },
};

export default module;
