/**
 * antimirov-partial-derivatives.ts – Antimirov's construction from partial derivatives
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Antimirov's algorithm turns a regular expression into an NFA without ever
 * normalizing a derivative. A state is a *set of terms*, where a term is a
 * concatenation of expression factors. The partial derivative of a term with
 * respect to a character is itself a set of terms, and the next state is the
 * union over the current state, with empty terms removed and duplicates
 * merged. This differs from the Brzozowski construction, which keeps a single
 * normalized derivative per state and therefore builds a DFA.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states × terms × n) in the worst case, small in practice
 *   Space: O(states × terms) for the explored NFA
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The character being consumed is YELLOW (comparing).
 *   - Characters already consumed are GREEN (sorted).
 *   - Remaining characters are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No normalization: terms keep their concatenation structure.
 *   - The state set is precisely the subset construction of the NFA.
 *   - Supported syntax: literals, ".", "|", "*", "+", "?", and parentheses.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** A node of the parsed regular expression. */
type Node =
    | { kind: "empty" }
    | { kind: "epsilon" }
    | { kind: "char"; value: string }
    | { kind: "any" }
    | { kind: "concat"; left: Node; right: Node }
    | { kind: "alt"; left: Node; right: Node }
    | { kind: "star"; child: Node };

/** A term is a concatenation of factors; the empty array stands for epsilon. */
type Term = Node[];

/** The largest state set kept, so a pathological expression stays bounded. */
const MAX_TERMS = 48;

/**
 * Parse a small regular expression into a syntax tree.
 *
 * @param source The expression text.
 * @returns The parsed tree.
 */
function parseRegex(source: string): Node {
    let pos = 0;

    function parseAlt(): Node {
        let node = parseConcat();
        while (source[pos] === "|") {
            pos += 1;
            node = { kind: "alt", left: node, right: parseConcat() };
        }
        return node;
    }

    function parseConcat(): Node {
        let node: Node | null = null;
        while (pos < source.length && source[pos] !== "|" && source[pos] !== ")") {
            const next = parseRepeat();
            node = node ? { kind: "concat", left: node, right: next } : next;
        }
        return node ?? { kind: "epsilon" };
    }

    function parseRepeat(): Node {
        let node = parseAtom();
        while (pos < source.length && "*+?".includes(source[pos] ?? "")) {
            const op = source[pos];
            pos += 1;
            if (op === "*") node = { kind: "star", child: node };
            else if (op === "+") node = { kind: "concat", left: node, right: { kind: "star", child: node } };
            else node = { kind: "alt", left: node, right: { kind: "epsilon" } };
        }
        return node;
    }

    function parseAtom(): Node {
        const ch = source[pos] ?? "";
        if (ch === "(") {
            pos += 1;
            const inner = parseAlt();
            if (source[pos] === ")") pos += 1;
            return inner;
        }
        pos += 1;
        if (ch === ".") return { kind: "any" };
        return { kind: "char", value: ch };
    }

    return parseAlt();
}

/**
 * Whether a node can match the empty string.
 *
 * @param node The node.
 * @returns True when epsilon is in its language.
 */
function nullableNode(node: Node): boolean {
    switch (node.kind) {
        case "epsilon":
            return true;
        case "concat":
            return nullableNode(node.left) && nullableNode(node.right);
        case "alt":
            return nullableNode(node.left) || nullableNode(node.right);
        case "star":
            return true;
        default:
            return false;
    }
}

/**
 * Whether a term can match the empty string.
 *
 * @param term The term.
 * @returns True when every factor is nullable.
 */
function nullableTerm(term: Term): boolean {
    return term.every(nullableNode);
}

/**
 * Render a node with explicit grouping.
 *
 * @param node The node.
 * @returns A display string.
 */
function showNode(node: Node): string {
    switch (node.kind) {
        case "empty":
            return "∅";
        case "epsilon":
            return "ε";
        case "char":
            return node.value;
        case "any":
            return ".";
        case "star":
            return `(${showNode(node.child)})*`;
        case "alt":
            return `(${showNode(node.left)}|${showNode(node.right)})`;
        case "concat":
            return `(${showNode(node.left)}${showNode(node.right)})`;
    }
}

/**
 * Render a term as factors joined by a center dot.
 *
 * @param term The term.
 * @returns A display string.
 */
function showTerm(term: Term): string {
    return term.length === 0 ? "ε" : term.map(showNode).join("·");
}

/**
 * The partial derivative of one node with respect to a character.
 *
 * @param node The node.
 * @param ch The character.
 * @returns A set of derivative terms.
 */
function pdNode(node: Node, ch: string): Term[] {
    switch (node.kind) {
        case "char":
            return node.value === ch ? [[]] : [];
        case "any":
            return ch.length === 1 ? [[]] : [];
        case "alt":
            return [...pdNode(node.left, ch), ...pdNode(node.right, ch)];
        case "star":
            return pdNode(node.child, ch).map((term) => [...term, node]);
        case "concat": {
            const fromLeft = pdNode(node.left, ch).map((term) => [...term, node.right]);
            const fromRight = nullableNode(node.left) ? pdNode(node.right, ch) : [];
            return [...fromLeft, ...fromRight];
        }
        default:
            return [];
    }
}

/**
 * The partial derivative of a term with respect to a character.
 *
 * @param term The term.
 * @param ch The character.
 * @returns A set of derivative terms.
 */
function pdTerm(term: Term, ch: string): Term[] {
    if (term.length === 0) return [];
    const head = term[0] as Node;
    const rest = term.slice(1);
    const fromHead = pdNode(head, ch).map((derived) => [...derived, ...rest]);
    const fromRest = nullableNode(head) ? pdTerm(rest, ch) : [];
    return [...fromHead, ...fromRest];
}

/**
 * Remove epsilon factors and drop terms that contain the empty language.
 *
 * @param term The raw term.
 * @returns The cleaned term, or null when it denotes the empty language.
 */
function cleanTerm(term: Term): Term | null {
    const out: Term = [];
    for (const node of term) {
        if (node.kind === "epsilon") continue;
        if (node.kind === "empty") return null;
        out.push(node);
    }
    return out;
}

/**
 * Clean a set of terms and remove duplicates.
 *
 * @param terms The raw term set.
 * @returns A stable, deduplicated set.
 */
function cleanSet(terms: Term[]): Term[] {
    const seen = new Set<string>();
    const out: Term[] = [];
    for (const raw of terms) {
        const term = cleanTerm(raw);
        if (!term) continue;
        const key = showTerm(term);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(term);
        if (out.length >= MAX_TERMS) break;
    }
    return out;
}

/**
 * One row of input characters with per-index states.
 *
 * @param text The input text.
 * @param index The current index.
 * @returns Character entities.
 */
function inputRow(text: string, index: number): VisualEntity[] {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) {
        states.set(i, i < index ? "sorted" : i === index ? "comparing" : "idle");
    }
    return makeCharacters(text, "input").map((char) => {
        const i = Number(char.metadata["index"]);
        return { ...char, state: states.get(i) ?? "idle" };
    });
}

/**
 * The Antimirov construction generator.
 *
 * @param input `{ regex, text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { regex?: string; text?: string } | null) ?? {};
    const source = (typeof task.regex === "string" ? task.regex : "(a|b)*abb").slice(0, 60);
    const text = (typeof task.text === "string" ? task.text : "aababb").slice(0, 40);

    const root = parseRegex(source);
    let step = 0;
    let state: Term[] = [[root]];

    yield {
        stepNumber: step,
        entities: inputRow(text, -1),
        edges: [],
        description: `Build the NFA for /${source}/ by partial derivatives, then run "${text}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { regex: source, text, terms: state.map(showTerm) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: inputRow(text, -1),
        edges: [],
        description: `The initial state is the single term {${showTerm([root])}}.`,
        codeLineNumber: 1,
        layout: "text",
        meta: { terms: state.map(showTerm), count: state.length },
    };
    step += 1;

    let accepted = false;
    let index = 0;
    for (; index < text.length; index += 1) {
        const ch = text[index] ?? "";

        yield {
            stepNumber: step,
            entities: inputRow(text, index),
            edges: [],
            description: `Consume "${ch}": differentiate every term in the current state.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { index, char: ch, terms: state.map(showTerm), count: state.length },
        };
        step += 1;

        const raw: Term[] = [];
        for (const term of state) raw.push(...pdTerm(term, ch));

        yield {
            stepNumber: step,
            entities: inputRow(text, index),
            edges: [],
            description: `The raw derivative has ${raw.length} term(s) before cleanup.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { index, char: ch, raw: raw.length },
        };
        step += 1;

        state = cleanSet(raw);

        yield {
            stepNumber: step,
            entities: inputRow(text, index),
            edges: [],
            description: `After dropping empty and duplicate terms the state has ${state.length} term(s).`,
            codeLineNumber: 4,
            layout: "text",
            meta: { index, char: ch, terms: state.map(showTerm), count: state.length },
        };
        step += 1;

        if (state.length === 0) {
            accepted = false;
            yield {
                stepNumber: step,
                entities: inputRow(text, index),
                edges: [],
                description: "No terms survive, so the NFA has no transition and the input is rejected.",
                codeLineNumber: 5,
                layout: "text",
                meta: { index, char: ch, terms: [], count: 0 },
            };
            step += 1;
            break;
        }

        yield {
            stepNumber: step,
            entities: inputRow(text, index),
            edges: [],
            description: `The next NFA state is {${state.map(showTerm).join(", ")}}.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { index, char: ch, terms: state.map(showTerm), count: state.length },
        };
        step += 1;
    }

    accepted = index === text.length && state.some(nullableTerm);

    yield {
        stepNumber: step,
        entities: inputRow(text, text.length),
        edges: [],
        description: `Accept if some term is nullable: ${accepted ? "match" : "no match"}.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { accepted, terms: state.map(showTerm), count: state.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: inputRow(text, text.length),
        edges: [],
        description: `Done: "${text}" ${accepted ? "matches" : "does not match"} /${source}/.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { accepted, regex: source, text },
    };
}

/** The Antimirov partial-derivatives module. */
const module: AlgorithmModule = {
    id: "antimirov-partial-derivatives",
    name: "Antimirov Partial Derivatives",
    category: "string",
    complexity: { time: "O(states × terms × n)", space: "O(states × terms)" },
    defaultInput: { regex: "(a|b)*abb", text: "aababb" },
    visualType: "text",
    run,
    pseudocode: [
        "parse the regular expression into a syntax tree",
        "start the state as the single term {regex}",
        "for each character of the input:",
        "take the partial derivative of every term",
        "drop empty terms and duplicate concatenations",
        "the result is the next state, an NFA state set",
        "after the last character, accept if some term is nullable",
        "done: report match or mismatch",
    ],
    education: {
        intuition:
            "A derivative answers the question: if the first character is c, what expression describes the rest of the match? Brzozowski keeps one normalized derivative per state, which merges states aggressively and yields a DFA. Antimirov keeps the derivative as a set of unnormalized concatenations, so different ways of matching stay separate. Each set is a state of an NFA, and the input is accepted when some surviving term can match the empty string.",
        invariants: [
            "A term in the current state matches the remaining input exactly when the original expression matched the consumed prefix followed by that remaining input.",
            "Cleaning a term removes only epsilon factors, which do not change its language.",
            "Deduplicating terms by their display form removes only identical concatenations.",
        ],
        correctness:
            "The partial derivative of a term is defined by structural recursion: a matching literal contributes epsilon, a concatenation differentiates its left factor and keeps the right, and an alternative unions both branches. Summing these sets over the state and cleaning them preserves the language of the derivative. Therefore after consuming a prefix the state denotes exactly the residuals of the original expression, and a nullable term at the end certifies a full match.",
        complexityRationale:
            "Each character differentiates every term in the state, and each differentiation walks the term's factors, so the work per character is proportional to the state size times the term size. The state sets are deduplicated and capped, and the explored states are kept for the whole run, giving the stated space bound.",
        uses: [
            "Compiling regular expressions to NFAs without determinization",
            "Teaching the difference between DFA and NFA state merging",
            "Lightweight regex engines and pattern filters",
        ],
        references: [
            "Antimirov, Partial Derivatives of Regular Expressions and Finite Automaton Constructions, Theoretical Computer Science, 1996",
            "Brzozowski, Derivatives of Regular Expressions, Journal of the ACM, 1964",
            "Owens, Reppy, and Turon, Regular-Expression Derivatives Reexamined, Journal of Functional Programming, 2009",
        ],
        workedExample:
            "For /(a|b)*abb/ and input \"aababb\", the start state is the single term (a|b)*·a·b·b. Consuming 'a' differentiates the star into ((a|b))*·a·b·b plus the branch that drops the star and differentiates a·b·b, producing two terms. Further characters keep splitting and pruning terms until the final state contains epsilon, so the input is accepted.",
    },
};

export default module;
