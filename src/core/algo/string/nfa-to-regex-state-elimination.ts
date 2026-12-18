/**
 * nfa-to-regex-state-elimination.ts – NFA to Regular Expression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kleene's state-elimination construction converts an automaton back into a
 * regular expression. Each ordered pair of states carries the expression for
 * all paths between them. Removing a state q rewires every path that entered q
 * and left it into one direct expression:
 *
 *     R[p][r] = R[p][r] | R[p][q] (R[q][q])* R[q][r]
 *
 * After every state except the start and the accept state is gone, the only
 * surviving expression describes exactly the accepted language.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) state eliminations, each touching O(n^2) pairs
 *   Space: O(n^2) expressions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being eliminated is YELLOW (pivot).
 *   - Edges that enter or leave it are BLUE (active).
 *   - The start state is GREEN (sorted) and the accept state is BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The construction preserves the accepted language at every removal.
 *   - Expression size can grow exponentially, so simplification matters.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** One labeled automaton transition. */
interface Transition {
    from: number;
    to: number;
    label: string;
}

/** The regular expression that matches nothing. */
const NONE = "∅";
/** The regular expression that matches the empty string. */
const EPS = "";

/** Render an internal expression for humans. */
function display(label: string): string {
    if (label === NONE) return "∅";
    if (label === EPS) return "ε";
    return label;
}

/** Whether the whole string is one balanced parenthesized group. */
function isWrapped(text: string): boolean {
    if (!text.startsWith("(") || !text.endsWith(")")) return false;
    let depth = 0;
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] === "(") depth += 1;
        else if (text[i] === ")") {
            depth -= 1;
            if (depth === 0 && i < text.length - 1) return false;
        }
    }
    return depth === 0;
}

/** Parenthesize a fragment when concatenation needs it. */
function atom(text: string): string {
    if (text.length <= 1 || isWrapped(text)) return text;
    return `(${text})`;
}

/** Union with light simplification. */
function union(a: string, b: string): string {
    if (a === NONE) return b;
    if (b === NONE) return a;
    if (a === b) return a;
    if (a === EPS) return `(${b}|)`;
    if (b === EPS) return `(${a}|)`;
    return `(${a}|${b})`;
}

/** Concatenation with light simplification. */
function concat(a: string, b: string): string {
    if (a === NONE || b === NONE) return NONE;
    if (a === EPS) return b;
    if (b === EPS) return a;
    return `${atom(a)}${atom(b)}`;
}

/** Kleene star with light simplification. */
function star(a: string): string {
    if (a === NONE || a === EPS) return EPS;
    if (a.length === 1) return `${a}*`;
    return `(${a})*`;
}

/** Read an input transition list, falling back to the default NFA. */
function readInput(input: unknown): {
    states: number;
    start: number;
    accept: number;
    transitions: Transition[];
} {
    const fallback = {
        states: 4,
        start: 0,
        accept: 3,
        transitions: [
            { from: 0, to: 1, label: "a" },
            { from: 1, to: 1, label: "a" },
            { from: 1, to: 2, label: "b" },
            { from: 2, to: 3, label: "b" },
        ],
    };
    const task =
        (input as {
            states?: number;
            start?: number;
            accept?: number;
            transitions?: Transition[];
        } | null) ?? {};
    const states =
        Number.isInteger(task.states) && (task.states as number) > 0
            ? Math.min(8, task.states as number)
            : fallback.states;
    const start =
        Number.isInteger(task.start) &&
        (task.start as number) >= 0 &&
        (task.start as number) < states
            ? (task.start as number)
            : 0;
    const accept =
        Number.isInteger(task.accept) &&
        (task.accept as number) >= 0 &&
        (task.accept as number) < states
            ? (task.accept as number)
            : states - 1;
    const transitions = Array.isArray(task.transitions)
        ? task.transitions.filter(
              (t) =>
                  t &&
                  Number.isInteger(t.from) &&
                  Number.isInteger(t.to) &&
                  t.from >= 0 &&
                  t.from < states &&
                  t.to >= 0 &&
                  t.to < states &&
                  typeof t.label === "string" &&
                  t.label.length > 0,
          )
        : fallback.transitions;
    const usable = transitions.filter((t) => t.from < states && t.to < states);
    return { states, start, accept, transitions: usable };
}

/**
 * The state-elimination generator.
 *
 * @param input `{ states, start, accept, transitions }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { states, start, accept, transitions } = readInput(input);
    const matrix = new Map<string, string>();
    const key = (p: number, q: number): string => `${p},${q}`;

    for (const transition of transitions) {
        matrix.set(
            key(transition.from, transition.to),
            union(matrix.get(key(transition.from, transition.to)) ?? NONE, transition.label),
        );
    }

    let step = 0;
    const eliminated = new Set<number>();

    const frame = (
        description: string,
        line: number,
        pivot: number,
        activeStates: Set<number>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let s = 0; s < states; s += 1) {
            let state: EntityState = "idle";
            if (s === pivot) state = "pivot";
            else if (activeStates.has(s)) state = "active";
            else if (s === start) state = "sorted";
            else if (s === accept) state = "path";
            entities.push({
                id: `state-${s}`,
                type: "node" as const,
                label: `q${s}`,
                value: s,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    index: s,
                    start: s === start,
                    accept: s === accept,
                    eliminated: eliminated.has(s),
                },
            });
        }

        const edges: VisualEdge[] = [];
        for (const [pair, label] of matrix) {
            if (label === NONE) continue;
            const [pText, qText] = pair.split(",");
            const p = Number(pText);
            const q = Number(qText);
            edges.push({
                id: `edge-${p}-${q}`,
                sourceId: `state-${p}`,
                targetId: `state-${q}`,
                label: display(label),
                state: p === pivot || q === pivot ? "active" : "idle",
                directed: true,
            });
        }

        const direct = matrix.get(key(start, accept)) ?? NONE;
        const answer = start === accept ? star(direct) : direct;
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                answer: display(answer),
                rawAnswer: answer,
                stateCount: states,
                edgeCount: edges.length,
                eliminated: [...eliminated].join(","),
                ...extra,
            },
        };
    };

    yield frame(`Convert a ${states}-state automaton into a regular expression.`, 0, -1, new Set());
    step += 1;

    const order: number[] = [];
    for (let s = 0; s < states; s += 1) {
        if (s !== start && s !== accept) order.push(s);
    }

    for (const q of order) {
        yield frame(`Eliminate state q${q}.`, 1, q, new Set([q]));
        step += 1;

        const loopLabel = matrix.get(key(q, q)) ?? EPS;
        const loop = star(loopLabel);
        yield frame(
            `The self-loop through q${q} contributes ${display(loopLabel)}, so paths may repeat it: ${display(loop)}.`,
            2,
            q,
            new Set([q]),
        );
        step += 1;

        const incoming: number[] = [];
        const outgoing: number[] = [];
        for (let s = 0; s < states; s += 1) {
            if (s === q) continue;
            if ((matrix.get(key(s, q)) ?? NONE) !== NONE) incoming.push(s);
            if ((matrix.get(key(q, s)) ?? NONE) !== NONE) outgoing.push(s);
        }

        if (incoming.length > 0 && outgoing.length > 0) {
            yield frame(
                `Rewire every entry into q${q} to every exit from q${q}.`,
                3,
                q,
                new Set([q, ...incoming, ...outgoing]),
            );
            step += 1;
        }

        for (const p of incoming) {
            for (const r of outgoing) {
                const before = matrix.get(key(p, r)) ?? NONE;
                const through = concat(
                    concat(matrix.get(key(p, q)) ?? NONE, loop),
                    matrix.get(key(q, r)) ?? NONE,
                );
                const after = union(before, through);
                matrix.set(key(p, r), after);
                yield frame(
                    `R[q${p}][q${r}] becomes ${display(after)} after routing through q${q}.`,
                    4,
                    q,
                    new Set([p, r]),
                );
                step += 1;
            }
        }

        for (const pair of [...matrix.keys()]) {
            const [pText, rText] = pair.split(",");
            if (Number(pText) === q || Number(rText) === q) matrix.delete(pair);
        }
        eliminated.add(q);
        yield frame(`Remove q${q} and every edge that touches it.`, 5, -1, new Set());
        step += 1;
    }

    const direct = matrix.get(key(start, accept)) ?? NONE;
    const answer = start === accept ? star(direct) : direct;
    yield frame(`Done: the language is ${display(answer)}.`, 6, -1, new Set(), { complete: true });
}

/** The NFA to Regex module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each pair of states as a bucket holding one regular expression for every path between them. Deleting a state pours all paths that used it into the buckets between their endpoints, using the state's own loop as a star in the middle. When only the start and accept states remain, their bucket is the whole language.",
        invariants: [
            "R[p][r] describes exactly the paths from p to r that avoid all eliminated states in the interior.",
            "Every remaining state is either the start, the accept, or not yet eliminated.",
            "The accepted language never changes when a state is eliminated.",
        ],
        correctness:
            "Any path from p to r either avoids q or can be split uniquely into a piece p to q, a repetition of q's self-loop, and a piece q to r. Rewiring adds exactly those split paths, so the language of the matrix is preserved. Induction over the elimination order shows the final matrix entry between start and accept equals the automaton's language.",
        complexityRationale:
            "There are at most n eliminations. Each one inspects O(n) incoming states times O(n) outgoing states, so the total is O(n^3) expression combinations. Storing the matrix takes O(n^2) entries, and expression size dominates the actual cost.",
        uses: [
            "Converting automata to regular expressions in compiler front ends",
            "Producing a readable specification from a DFA",
            "Teaching Kleene's theorem constructively",
        ],
        references: [
            "Kleene, Representation of Events in Nerve Nets and Finite Automata, 1956",
            "Hopcroft, Motwani, and Ullman, Introduction to Automata Theory, Languages, and Computation",
        ],
        workedExample:
            "For the automaton 0 -a-> 1, 1 -a-> 1, 1 -b-> 2, 2 -b-> 3, eliminating q1 gives R[0][2] = a a* b, and eliminating q2 gives R[0][3] = a a* b b.",
    },
    id: "nfa-to-regex-state-elimination",
    name: "NFA to Regex (State Elimination)",
    category: "string",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        states: 4,
        start: 0,
        accept: 3,
        transitions: [
            { from: 0, to: 1, label: "a" },
            { from: 1, to: 1, label: "a" },
            { from: 1, to: 2, label: "b" },
            { from: 2, to: 3, label: "b" },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the transition labels, treating a missing edge as the empty language",
        "while some state q other than the start or accept remains",
        "let loop be the star of q's self-loop expression",
        "for every p with an edge into q and every r with an edge out of q",
        "set R[p][r] = R[p][r] | R[p][q] loop R[q][r]",
        "remove q and every edge that touches it",
        "done: the answer is R[start][accept]",
    ],
};

export default module;
