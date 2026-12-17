/**
 * subset-construction.ts – Subset Construction.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(2^n)", space: "O(2^n)"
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

/** Thompson construction: compile the parsed regex into an epsilon-NFA. */
function buildNfa(root: RegexNode): Nfa {
    const eps: number[][] = [];
    const move = new Map<string, number[]>();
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
    const build = (node: RegexNode): { start: number; end: number } => {
        switch (node.kind) {
            case "empty": {
                const s = newState();
                return { start: s, end: s };
            }
            case "char": {
                const s = newState();
                const e = newState();
                addMove(s, node.ch, e);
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
                return { start: s, end: e };
            }
            case "plus": {
                const frag = build(node.node);
                const e = newState();
                addEps(frag.end, frag.start);
                addEps(frag.end, e);
                return { start: frag.start, end: e };
            }
            case "opt": {
                const s = newState();
                const e = newState();
                const frag = build(node.node);
                addEps(s, frag.start);
                addEps(s, e);
                addEps(frag.end, e);
                return { start: s, end: e };
            }
        }
    };
    const frag = build(root);
    return { eps, move, start: frag.start, accept: frag.end, size };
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
    yield F([cell(0, 0, re, "idle")], `Subset construction for regex "${re}".`, 0);
    step += 1;

    const nfa = buildNfa(parseRegex(re));
    const alphabet = [...new Set([...re].filter((ch) => !META.includes(ch)))].sort();
    const eclose = (states: number[]): number[] => {
        const out = new Set(states);
        const stack = [...states];
        while (stack.length > 0) {
            const s = stack.pop() as number;
            for (const q of nfa.eps[s] ?? [])
                if (!out.has(q)) {
                    out.add(q);
                    stack.push(q);
                }
        }
        return [...out].sort((x, y) => x - y);
    };

    const start = eclose([nfa.start]);
    yield F(
        start.map((s, i) => cell(1, i, String(s), "sorted")),
        `ε-closure({${nfa.start}}) = {${start.join(",")}} = D0.`,
        1,
    );
    step += 1;

    const names = new Map<string, number>();
    const dfa: Array<{ set: number[]; trans: Record<string, number> }> = [];
    const key = (s: number[]): string => s.join(",");
    names.set(key(start), 0);
    dfa.push({ set: start, trans: {} });
    const queue: number[][] = [start];
    // shortcut: DFA states capped at 64 to keep a pathological regex bounded
    while (queue.length > 0 && dfa.length < 64) {
        const cur = queue.shift() as number[];
        for (const ch of alphabet) {
            const mv: number[] = [];
            for (const s of cur) mv.push(...(nfa.move.get(`${s},${ch}`) ?? []));
            const c = eclose(mv);
            if (c.length === 0) continue;
            if (!names.has(key(c))) {
                names.set(key(c), dfa.length);
                dfa.push({ set: c, trans: {} });
                queue.push(c);
            }
            (dfa[names.get(key(cur)) as number] as { trans: Record<string, number> }).trans[ch] =
                names.get(key(c)) as number;
        }
    }

    const accepting = dfa.flatMap((d, i) => (d.set.includes(nfa.accept) ? [i] : []));
    for (let i = 0; i < dfa.length; i += 1) {
        const d = dfa[i] as { set: number[]; trans: Record<string, number> };
        const arrows = alphabet.map((ch) => `${ch}→${d.trans[ch] ?? "-"}`).join(" ");
        yield F(
            d.set.map((s, k) => cell(2 + (i % 4), k, String(s), "comparing")),
            `D${i}={${d.set.join(",")}} ${arrows}${accepting.includes(i) ? " (accepting)" : ""}.`,
            i % 2 === 0 ? 2 : 3,
            { state: i },
        );
        step += 1;
    }

    const transitions: Record<string, number> = {};
    dfa.forEach((d, i) => {
        for (const [ch, target] of Object.entries(d.trans)) transitions[`${i},${ch}`] = target;
    });
    yield F(
        dfa.map((d, i) => cell(9, i, `D${i}`, accepting.includes(i) ? "sorted" : "idle")),
        `${dfa.length} DFA states over [${alphabet.join(",")}]; start D0; accepting ${accepting.join(",") || "none"}.`,
        4,
        { states: dfa.length, transitions, accepting, alphabet: alphabet.join("") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Subset construction converts a nondeterministic finite automaton to a deterministic one by making each DFA state represent a set of NFA states. Starting from the epsilon-closure of the start state, each transition moves the whole set on a symbol and takes its epsilon-closure, creating a new DFA state for each new set.",
        invariants: [
            "A DFA state's set equals exactly the NFA states reachable after reading the input that led to it.",
            "Epsilon-closure is applied after every move so the set is complete.",
        ],
        correctness:
            "The NFA accepts an input iff its reachable set after that input contains an accepting state. By induction the DFA state reached by the same input holds exactly that set, so marking sets containing accept states as accepting gives a DFA equivalent to the NFA.",
        complexityRationale:
            "There are at most 2^n subset states for n NFA states; each is discovered once and processed over sigma symbols with epsilon-closure costing O(n), giving O(2^n·n·sigma) time and O(2^n) space.",
        uses: [
            "Converting regex NFAs to DFAs in lexer generators",
            "Implementing regular-expression engines",
            "Deterministic matching hardware",
        ],
        references: [
            "Sipser, Introduction to the Theory of Computation, Chapter 1",
            "Aho et al., Compilers: Principles, Techniques, and Tools, Chapter 3",
        ],
        workedExample:
            "For regex \"a(b|c)\", the epsilon-closure of the start is {0}; reading 'a' reaches a state whose closure includes the branch points for 'b' and 'c'; each branch leads to a distinct subset, producing a DFA whose accepting states contain the NFA accept state.",
    },
    id: "subset-construction",
    name: "Subset Construction",
    category: "string",
    complexity: { time: "O(2^n)", space: "O(2^n)" },
    defaultInput: { regex: "a(b|c)" },
    visualType: "grid",
    run,
    pseudocode: [
        "compute epsilon closure of start state set",
        "map new state sets to DFA state numbers",
        "add unseen sets to the worklist queue",
        "compute move on each alphabet symbol and close under epsilon transitions",
        "repeat until the worklist empties; report DFA states and transition table",
    ],
};

export default module;
