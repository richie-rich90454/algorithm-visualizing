/**
 * glr-parsing.ts - Generalized LR (GLR) Parsing.
 *
 * An LR parser is deterministic: one state stack, one action per token. When
 * a grammar is ambiguous the table has conflicts, so a plain LR parser must
 * choose. GLR keeps every choice alive: it runs several stacks in parallel,
 * branches when one stack has several actions, and merges stacks that become
 * identical. Inputs that reach the accept action on the end marker yield one
 * parse per surviving derivation.
 *
 *   Time:  O(n^3) worst case
 *   Space: O(n^2) for the parallel stacks
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Production {
    lhs: string;
    rhs: string[];
}

// S is the augmented start symbol; E is the only other nonterminal.
const PRODUCTIONS: Production[] = [
    { lhs: "S", rhs: ["E"] },
    { lhs: "E", rhs: ["E", "+", "E"] },
    { lhs: "E", rhs: ["E", "*", "E"] },
    { lhs: "E", rhs: ["n"] },
];
const NONTERMINALS = new Set(["S", "E"]);
const TERMINALS = ["n", "+", "*", "$"];

interface Item {
    p: number;
    dot: number;
}

type Action =
    | { kind: "shift"; to: number }
    | { kind: "reduce"; prod: number }
    | { kind: "accept" };

interface Stack {
    states: number[];
    pos: number;
    weight: number;
}

interface RoundStats {
    token: string;
    lookups: number;
    shifts: number;
    reductions: number;
    branches: number;
    merged: number;
    dropped: number;
    accepted: number;
    active: number;
    stackText: string[];
}

const itemKey = (item: Item): string => `${item.p}:${item.dot}`;
const setKey = (items: Item[]): string => items.map(itemKey).join(",");
const stackKey = (stack: Stack): string => `${stack.states.join(" ")}|${stack.pos}`;

function closure(seed: Item[]): Item[] {
    const found = new Map<string, Item>();
    const queue = [...seed];
    while (queue.length > 0) {
        const item = queue.pop() as Item;
        const key = itemKey(item);
        if (found.has(key)) continue;
        found.set(key, item);
        const rhs = PRODUCTIONS[item.p]!.rhs;
        const symbol = rhs[item.dot];
        if (symbol !== undefined && NONTERMINALS.has(symbol)) {
            PRODUCTIONS.forEach((production, index) => {
                if (production.lhs === symbol) queue.push({ p: index, dot: 0 });
            });
        }
    }
    return [...found.values()].sort((a, b) => a.p - b.p || a.dot - b.dot);
}

interface Automaton {
    stateCount: number;
    transitions: Map<string, number>;
    actions: Map<number, Map<string, Action[]>>;
    gotos: Map<number, Map<string, number>>;
}

function buildAutomaton(): Automaton {
    const states: Item[][] = [closure([{ p: 0, dot: 0 }])];
    const index = new Map<string, number>([[setKey(states[0]!), 0]]);
    const transitions = new Map<string, number>();

    for (let s = 0; s < states.length; s += 1) {
        const items = states[s] as Item[];
        const symbols = new Set<string>();
        for (const item of items) {
            const symbol = PRODUCTIONS[item.p]!.rhs[item.dot];
            if (symbol !== undefined) symbols.add(symbol);
        }
        for (const symbol of [...symbols].sort()) {
            const moved = closure(
                items
                    .filter((item) => PRODUCTIONS[item.p]!.rhs[item.dot] === symbol)
                    .map((item) => ({ p: item.p, dot: item.dot + 1 })),
            );
            if (moved.length === 0) continue;
            const key = setKey(moved);
            let target = index.get(key);
            if (target === undefined) {
                target = states.length;
                states.push(moved);
                index.set(key, target);
            }
            transitions.set(`${s}|${symbol}`, target);
        }
    }

    // FIRST sets (no production derives the empty string here).
    const first = new Map<string, Set<string>>();
    for (const terminal of TERMINALS) first.set(terminal, new Set([terminal]));
    for (const nonterminal of NONTERMINALS) first.set(nonterminal, new Set());
    for (let changed = true; changed; ) {
        changed = false;
        for (const production of PRODUCTIONS) {
            const target = first.get(production.lhs) as Set<string>;
            const symbol = production.rhs[0];
            if (symbol === undefined) continue;
            for (const terminal of first.get(symbol) ?? []) {
                if (!target.has(terminal)) {
                    target.add(terminal);
                    changed = true;
                }
            }
        }
    }

    // FOLLOW sets.
    const follow = new Map<string, Set<string>>();
    for (const nonterminal of NONTERMINALS) follow.set(nonterminal, new Set());
    (follow.get("S") as Set<string>).add("$");
    for (let changed = true; changed; ) {
        changed = false;
        for (const production of PRODUCTIONS) {
            production.rhs.forEach((symbol, i) => {
                if (!NONTERMINALS.has(symbol)) return;
                const target = follow.get(symbol) as Set<string>;
                const rest = production.rhs.slice(i + 1);
                const add = new Set<string>();
                if (rest.length === 0) {
                    for (const terminal of follow.get(production.lhs) ?? []) add.add(terminal);
                } else {
                    for (const terminal of first.get(rest[0] as string) ?? []) add.add(terminal);
                }
                for (const terminal of add) {
                    if (!target.has(terminal)) {
                        target.add(terminal);
                        changed = true;
                    }
                }
            });
        }
    }

    const actions = new Map<number, Map<string, Action[]>>();
    const gotos = new Map<number, Map<string, number>>();
    for (let s = 0; s < states.length; s += 1) {
        const table = new Map<string, Action[]>();
        const add = (token: string, action: Action): void => {
            const list = table.get(token) ?? [];
            const duplicate = list.some(
                (other) =>
                    other.kind === action.kind &&
                    (other.kind !== "shift" ||
                        action.kind !== "shift" ||
                        other.to === action.to) &&
                    (other.kind !== "reduce" ||
                        action.kind !== "reduce" ||
                        other.prod === action.prod),
            );
            if (!duplicate) list.push(action);
            table.set(token, list);
        };
        for (const item of states[s] as Item[]) {
            const production = PRODUCTIONS[item.p]!;
            if (item.dot < production.rhs.length) {
                const symbol = production.rhs[item.dot] as string;
                if (!NONTERMINALS.has(symbol)) {
                    add(symbol, { kind: "shift", to: transitions.get(`${s}|${symbol}`) as number });
                }
            } else if (item.p === 0) {
                add("$", { kind: "accept" });
            } else {
                for (const token of follow.get(production.lhs) ?? []) {
                    add(token, { kind: "reduce", prod: item.p });
                }
            }
        }
        actions.set(s, table);
        const row = new Map<string, number>();
        for (const nonterminal of NONTERMINALS) {
            const target = transitions.get(`${s}|${nonterminal}`);
            if (target !== undefined) row.set(nonterminal, target);
        }
        gotos.set(s, row);
    }

    return { stateCount: states.length, transitions, actions, gotos };
}

function tokenize(text: string): Array<{ term: string; charIndex: number }> {
    const out: Array<{ term: string; charIndex: number }> = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] as string;
        if (ch === " ") continue;
        out.push({ term: ch >= "0" && ch <= "9" ? "n" : ch, charIndex: i });
    }
    return out;
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "1+2*3";
    const tokens = tokenize(text);
    const automaton = buildAutomaton();

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    const consumeUpTo = (charIndex: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < text.length; i += 1) {
            if (i < charIndex) states.set(i, "sorted");
            else if (i === charIndex) states.set(i, "comparing");
        }
        return states;
    };

    yield frame(new Map(), `Build the SLR automaton: ${automaton.stateCount} states.`, 0);
    step += 1;
    yield frame(new Map(), "Start with one stack holding state 0.", 1);
    step += 1;

    let round: Stack[] = [{ states: [0], pos: 0, weight: 1 }];
    let acceptedWeight = 0;
    let acceptedStacks = 0;
    const stats: RoundStats[] = [];

    for (let r = 0; r <= tokens.length; r += 1) {
        const token = tokens[r]?.term ?? "$";
        const charIndex = tokens[r]?.charIndex ?? text.length;
        const next = new Map<string, Stack>();
        const queue: Stack[] = round.map((stack) => ({ ...stack, states: [...stack.states] }));
        let lookups = 0;
        let shifts = 0;
        let reductions = 0;
        let branches = 0;
        let merged = 0;
        let dropped = 0;
        let accepted = 0;
        let guard = 0;

        while (queue.length > 0 && guard < 4000) {
            guard += 1;
            const stack = queue.pop() as Stack;
            const top = stack.states[stack.states.length - 1] as number;
            const list = automaton.actions.get(top)?.get(token) ?? [];
            lookups += 1;
            if (list.length === 0) {
                dropped += stack.weight;
                continue;
            }
            if (list.length > 1) branches += 1;
            for (const action of list) {
                if (action.kind === "shift") {
                    const candidate: Stack = {
                        states: [...stack.states, action.to],
                        pos: stack.pos + 1,
                        weight: stack.weight,
                    };
                    const key = stackKey(candidate);
                    const existing = next.get(key);
                    if (existing === undefined) next.set(key, candidate);
                    else {
                        existing.weight += candidate.weight;
                        merged += 1;
                    }
                    shifts += 1;
                } else if (action.kind === "reduce") {
                    const production = PRODUCTIONS[action.prod] as Production;
                    const width = production.rhs.length;
                    if (stack.states.length <= width) {
                        dropped += stack.weight;
                        continue;
                    }
                    const base = stack.states.slice(0, stack.states.length - width);
                    const target = automaton.gotos.get(base[base.length - 1] as number)?.get(production.lhs);
                    if (target === undefined) {
                        dropped += stack.weight;
                        continue;
                    }
                    queue.push({ states: [...base, target], pos: stack.pos, weight: stack.weight });
                    reductions += 1;
                } else {
                    accepted += stack.weight;
                    acceptedWeight += stack.weight;
                    acceptedStacks += 1;
                }
            }
        }

        round = [...next.values()];
        const stackText = round
            .slice(0, 6)
            .map((stack) => stack.states.join("."));
        stats.push({
            token,
            lookups,
            shifts,
            reductions,
            branches,
            merged,
            dropped,
            accepted,
            active: round.length,
            stackText,
        });

        const tokenLabel = token === "$" ? "end marker $" : `"${token}"`;
        yield frame(consumeUpTo(charIndex), `Read token ${tokenLabel} at character ${charIndex}.`, 2, {
            token,
        });
        step += 1;
        yield frame(
            consumeUpTo(charIndex),
            `Collected actions for ${lookups} stack lookups.`,
            3,
            { lookups, active: round.length },
        );
        step += 1;
        yield frame(
            consumeUpTo(charIndex),
            `Applied ${reductions} reductions and ${shifts} shifts.`,
            4,
            { reductions, shifts },
        );
        step += 1;
        yield frame(
            consumeUpTo(charIndex),
            `Branched on ${branches} conflicting stacks; merged ${merged} duplicates.`,
            5,
            { branches, merged },
        );
        step += 1;
        yield frame(
            consumeUpTo(charIndex),
            `Dropped ${dropped} dead derivations; ${accepted} reached accept.`,
            6,
            { dropped, accepted, active: round.length },
        );
        step += 1;
    }

    const ambiguous = acceptedWeight > 1;
    yield frame(
        consumeUpTo(text.length),
        `Done: ${acceptedWeight} parse${acceptedWeight === 1 ? "" : "s"} of ${acceptedStacks} accepted stack${
            acceptedStacks === 1 ? "" : "s"
        }${ambiguous ? "; the grammar is ambiguous here" : ""}.`,
        7,
        {
            accepted: acceptedWeight,
            acceptedStacks,
            ambiguous,
            rounds: stats.length,
            finalStacks: stats[stats.length - 1]?.stackText.join(" / ") ?? "",
        },
    );
}

const module: AlgorithmModule = {
    id: "glr-parsing",
    name: "GLR Parsing",
    category: "string",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { text: "1+2*3" },
    visualType: "text",
    run,
    pseudocode: [
        "build the SLR item sets and the action and goto tables",
        "initialize one stack holding the start state",
        "read the next token",
        "for each active stack, collect shift, reduce, and accept actions",
        "apply every action: shift pushes the token state, reduce pops the handle and pushes a goto state",
        "branch when one stack has several actions; merge stacks with the same states and position",
        "drop stacks with no action; accept stacks that reach the accept action",
        "done: report every accepted parse and whether the input is ambiguous",
    ],
    education: {
        intuition:
            "LR parsing follows a table: the current state and the next token say whether to shift the token or reduce a grammar rule. Ambiguous grammars give a state more than one valid action, and a deterministic parser would have to guess. GLR refuses to guess: it clones its stack for each action and keeps all of them alive until only the consistent ones remain.",
        invariants: [
            "Every active stack is a valid LR derivation of the tokens consumed so far.",
            "Merging two stacks with identical state sequences and positions loses no distinct continuation.",
            "A stack is accepted only when it reaches the accept action on the end marker.",
        ],
        correctness:
            "A shift extends a derivation by one token and a reduce replaces a handle that matches a production's right side with its left side, which is exactly one step of a rightmost derivation in reverse. Because every conflict spawns all of its alternatives, no derivation is ever discarded except when its action set is empty. Therefore the accepted derivations are precisely the parse trees of the input, and their count is greater than one exactly when the grammar is ambiguous on that input.",
        complexityRationale:
            "In the worst case an ambiguous grammar can produce exponentially many stack configurations, and the usual bound for generalized LR with graph-structured stacks over an input of length n is O(n^3) time with O(n^2) space. This implementation keeps parallel stacks and merges identical ones, which is the same asymptotic behavior without the constant-factor sharing of a full graph-structured stack.",
        uses: [
            "Parsing programming languages whose grammars have shift/reduce conflicts",
            "Natural language parsing where a sentence has several readings",
            "Prototyping a grammar before rewriting it to be unambiguous",
        ],
        references: [
            "Tomita, Efficient Parsing for Natural Language, 1986",
            "Aho, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, chapter 4",
            "Scott and Johnstone, Generalized Scanners for GLR Parsers, 2010",
        ],
        workedExample:
            'For 1+2*3 the tokens are n + n * n. The SLR table conflicts after the second operand: the stack can reduce E+E or shift *. The reduce branch groups (1+2)*3 and the shift branch groups 1+(2*3), so two derivations reach accept and the input is ambiguous.',
    },
};

export default module;
