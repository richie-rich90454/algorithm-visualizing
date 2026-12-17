/**
 * thompson-nfa-construction.ts – Thompson NFA.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(|regex|)", space: "O(|regex|)"
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(r: number, c: number, label: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell",
        label,
        value: 0,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    } as unknown as VisualEntity;
}

type RegexNode =
    | { kind: "char"; ch: string }
    | { kind: "empty" }
    | { kind: "concat"; parts: RegexNode[] }
    | { kind: "alt"; parts: RegexNode[] }
    | { kind: "star"; node: RegexNode }
    | { kind: "plus"; node: RegexNode }
    | { kind: "opt"; node: RegexNode };

const META = "()|*+?";

/** Recursive-descent parser for a small regex subset (literals, |, (), *, +, ?). */
function parseRegex(pattern: string): RegexNode {
    let at = 0;
    let depth = 0;
    const peek = (): string => pattern[at] ?? "";
    const parseAlt = (): RegexNode => {
        const parts = [parseConcat()];
        while (peek() === "|") {
            at += 1;
            parts.push(parseConcat());
        }
        return parts.length === 1 ? (parts[0] as RegexNode) : { kind: "alt", parts };
    };
    const parseConcat = (): RegexNode => {
        const parts: RegexNode[] = [];
        while (at < pattern.length && peek() !== ")" && peek() !== "|") parts.push(parseRepeat());
        if (parts.length === 0) return { kind: "empty" };
        return parts.length === 1 ? (parts[0] as RegexNode) : { kind: "concat", parts };
    };
    const parseRepeat = (): RegexNode => {
        let node = parseAtom();
        for (;;) {
            const ch = peek();
            if (ch === "*") node = { kind: "star", node };
            else if (ch === "+") node = { kind: "plus", node };
            else if (ch === "?") node = { kind: "opt", node };
            else return node;
            at += 1;
        }
    };
    const parseAtom = (): RegexNode => {
        const ch = peek();
        if (ch === "(" && depth < 32) {
            at += 1;
            depth += 1;
            const inner = parseAlt();
            depth -= 1;
            if (peek() === ")") at += 1;
            return inner;
        }
        at += 1;
        return ch === "" ? { kind: "empty" } : { kind: "char", ch };
    };
    return parseAlt();
}

interface Nfa {
    eps: number[][];
    move: Map<string, number[]>;
    start: number;
    accept: number;
    size: number;
}

interface BuildEvent {
    line: number;
    description: string;
    start: number;
    end: number;
    edges: Array<[number, string, number]>;
}

/** Thompson construction: compile the parsed regex into an epsilon-NFA, recording each fragment. */
function buildNfa(root: RegexNode): { nfa: Nfa; events: BuildEvent[] } {
    const eps: number[][] = [];
    const move = new Map<string, number[]>();
    const events: BuildEvent[] = [];
    let size = 0;
    const newState = (): number => {
        eps.push([]);
        return size++;
    };
    const addEps = (from: number, to: number): void => {
        (eps[from] as number[]).push(to);
    };
    const addMove = (from: number, ch: string, to: number): void => {
        const key = `${from},${ch}`;
        move.set(key, [...(move.get(key) ?? []), to]);
    };
    const snapshot = (): Array<[number, string, number]> => {
        const edges: Array<[number, string, number]> = [];
        for (let from = 0; from < eps.length; from += 1)
            for (const to of eps[from] as number[]) edges.push([from, "ε", to]);
        for (const [key, targets] of move) {
            const [from, ch] = key.split(",") as [string, string];
            for (const to of targets) edges.push([Number(from), ch, to]);
        }
        return edges;
    };
    const record = (line: number, description: string, start: number, end: number): void => {
        events.push({ line, description, start, end, edges: snapshot() });
    };
    const build = (node: RegexNode): { start: number; end: number } => {
        switch (node.kind) {
            case "empty": {
                const s = newState();
                record(0, "Empty expression: one state is both start and accept.", s, s);
                return { start: s, end: s };
            }
            case "char": {
                const s = newState();
                const e = newState();
                addMove(s, node.ch, e);
                record(
                    0,
                    `Literal '${node.ch}': new start ${s} and accept ${e} joined by '${node.ch}'.`,
                    s,
                    e,
                );
                return { start: s, end: e };
            }
            case "concat": {
                const first = build(node.parts[0] as RegexNode);
                let end = first.end;
                for (const part of node.parts.slice(1)) {
                    const next = build(part);
                    addEps(end, next.start);
                    end = next.end;
                }
                record(
                    2,
                    `Concatenation: link the fragments with epsilon edges (start ${first.start}, accept ${end}).`,
                    first.start,
                    end,
                );
                return { start: first.start, end };
            }
            case "alt": {
                const s = newState();
                const e = newState();
                for (const part of node.parts) {
                    const frag = build(part);
                    addEps(s, frag.start);
                    addEps(frag.end, e);
                }
                record(
                    1,
                    `Union: new split state ${s} branches into ${node.parts.length} fragment(s) and joins at ${e}.`,
                    s,
                    e,
                );
                return { start: s, end: e };
            }
            case "star": {
                const s = newState();
                const e = newState();
                const frag = build(node.node);
                addEps(s, frag.start);
                addEps(s, e);
                addEps(frag.end, frag.start);
                addEps(frag.end, e);
                record(3, `Kleene star: wrap the fragment in a loop between ${s} and ${e}.`, s, e);
                return { start: s, end: e };
            }
            case "plus": {
                const frag = build(node.node);
                const e = newState();
                addEps(frag.end, frag.start);
                addEps(frag.end, e);
                record(
                    3,
                    `One or more: loop the fragment back on itself and exit at ${e}.`,
                    frag.start,
                    e,
                );
                return { start: frag.start, end: e };
            }
            case "opt": {
                const s = newState();
                const e = newState();
                const frag = build(node.node);
                addEps(s, frag.start);
                addEps(s, e);
                addEps(frag.end, e);
                record(3, `Optional: allow skipping the fragment between ${s} and ${e}.`, s, e);
                return { start: s, end: e };
            }
        }
    };
    const frag = build(root);
    return { nfa: { eps, move, start: frag.start, accept: frag.end, size }, events };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { regex?: string } | null) ?? {};
    // shortcut: patterns are capped at 128 characters, plenty for a teaching example
    const re = (t.regex ?? "a(b|c)").slice(0, 128);
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { comparisons: 0, matches: [], ...meta },
    });
    yield F([cell(0, 0, re, "idle")], `Thompson NFA for regex "${re}".`, 0);
    step += 1;

    const { nfa, events } = buildNfa(parseRegex(re));

    for (const event of events) {
        const cells = event.edges.map(([from, label, to], i) =>
            cell(
                2,
                i,
                `${from}-${label}→${to}`,
                from >= event.start && to <= event.end ? "sorted" : "idle",
            ),
        );
        yield F(cells, event.description, event.line, {
            start: event.start,
            accept: event.end,
            edges: event.edges.length,
        });
        step += 1;
    }

    const finalEdges: Array<[number, string, number]> = [];
    for (let from = 0; from < nfa.eps.length; from += 1)
        for (const to of nfa.eps[from] as number[]) finalEdges.push([from, "ε", to]);
    for (const [key, targets] of nfa.move) {
        const [from, ch] = key.split(",") as [string, string];
        for (const to of targets) finalEdges.push([Number(from), ch, to]);
    }
    const cells = finalEdges.map(([from, label, to], i) =>
        cell(2, i, `${from}-${label}→${to}`, "sorted"),
    );
    yield F(
        cells,
        `Complete NFA: ${nfa.size} states, ${finalEdges.length} edges, start ${nfa.start}, accept ${nfa.accept}.`,
        4,
        {
            states: nfa.size,
            edges: finalEdges.length,
            start: nfa.start,
            accept: nfa.accept,
        },
    );
    step += 1;
    yield F(
        cells,
        `Accept state ${nfa.accept} is reached on exactly the strings that match "${re}".`,
        5,
        {
            states: nfa.size,
            start: nfa.start,
            accept: nfa.accept,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Thompson's construction turns a regular expression into an NFA by building small fragments for each subexpression and combining them with epsilon transitions. Literals get a start and accept state; union uses a new split and join, concatenation links accept to start, and star adds a loop.",
        invariants: [
            "Each fragment has exactly one start and one accept state.",
            "No transition leaves a fragment's accept state or enters its start, so fragments compose cleanly.",
        ],
        correctness:
            "Each constructor preserves the language of the subexpression it builds: union gives the union of languages, concatenation their concatenation, and star the Kleene closure. By structural induction the final NFA accepts exactly the strings described by the regex.",
        complexityRationale:
            "Every operator and literal adds a constant number of states and transitions, so construction time and NFA size are O(|regex|), with O(|regex|) space for the graph.",
        uses: [
            "The front end of regular-expression engines",
            "Lexer generators",
            "Implementing regex matching via Thompson simulation",
        ],
        references: [
            "Thompson, Programming Techniques: Regular Expression Search Algorithm, 1968",
            "Sipser, Introduction to the Theory of Computation, Chapter 1",
        ],
        workedExample:
            "For \"a(b|c)\", a literal fragment for 'a' is concatenated with a union fragment whose epsilon branches lead to 'b' and 'c'; the combined NFA has a single start and accept state and reaches accept on \"ab\" or \"ac\".",
    },
    id: "thompson-nfa-construction",
    name: "Thompson NFA",
    category: "string",
    complexity: { time: "O(|regex|)", space: "O(|regex|)" },
    defaultInput: { regex: "a(b|c)" },
    visualType: "grid",
    run,
    pseudocode: [
        "create fragment with start and accept states",
        "add epsilon branches for alternation choice",
        "concatenate fragments linking accept to start",
        "wrap fragment with epsilon loop for star",
        "assign unique numbers to all NFA states",
        "connect transitions preserving regex order; report complete NFA state graph",
    ],
};

export default module;
