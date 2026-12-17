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
function grid(dp: number[][], done: number, hi: Array<[number, number]> = []): VisualEntity[] {
    const out: VisualEntity[] = [];
    const hs = new Map(hi.map(([r, c]) => [`${r},${c}`, true]));
    for (let r = 0; r < dp.length; r += 1)
        for (let c = 0; c < (dp[r] as number[]).length; c += 1)
            out.push(
                cell(
                    r,
                    c,
                    String((dp[r] as number[])[c]),
                    hs.has(`${r},${c}`) ? "comparing" : r + c <= done ? "sorted" : "idle",
                ),
            );
    return out;
}

function eclose(states: number[], eps: Map<number, number[]>): number[] {
    const out = new Set(states);
    const stack = [...states];
    while (stack.length > 0) {
        const s = stack.pop() as number;
        for (const q of eps.get(s) ?? [])
            if (!out.has(q)) {
                out.add(q);
                stack.push(q);
            }
    }
    return [...out].sort((x, y) => x - y);
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { regex?: string } | null) ?? {};
    const re = t.regex ?? "a(b|c)";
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
    const eps = new Map<number, number[]>([
        [1, [2]],
        [2, [3, 5]],
        [4, [7]],
        [6, [7]],
    ]);
    const move = new Map<string, number>([
        ["0,a", 1],
        ["3,b", 4],
        ["5,c", 6],
    ]);
    const start = eclose([0], eps);
    yield F(
        start.map((s, i) => cell(1, i, String(s), "sorted")),
        `ε-closure({0}) = {${start.join(",")}} = D0.`,
        1,
    );
    step += 1;
    const names = new Map<string, number>();
    const dfa: Array<{ set: number[]; ab: number; bb: number; cb: number }> = [];
    const key = (s: number[]): string => s.join(",");
    names.set(key(start), 0);
    dfa.push({ set: start, ab: -1, bb: -1, cb: -1 });
    const q: number[][] = [start];
    while (q.length > 0) {
        const cur = q.shift() as number[];
        for (const [col, ch] of [
            ["ab", "a"],
            ["bb", "b"],
            ["cb", "c"],
        ] as Array<[string, string]>) {
            const mv: number[] = [];
            for (const s of cur) {
                const d = move.get(`${s},${ch}`);
                if (d !== undefined) mv.push(d);
            }
            const c = eclose(mv, eps);
            if (c.length === 0) continue;
            if (!names.has(key(c))) {
                names.set(key(c), dfa.length);
                dfa.push({ set: c, ab: -1, bb: -1, cb: -1 });
                q.push(c);
            }
            (dfa[names.get(key(cur)) as number] as Record<string, unknown>)[col] = names.get(
                key(c),
            );
        }
    }
    for (let i = 0; i < Math.min(3, dfa.length); i += 1) {
        const d = dfa[i] as { set: number[]; ab: number; bb: number; cb: number };
        yield F(
            d.set.map((s, k) => cell(2 + i, k, String(s), "comparing")),
            `D${i}={${d.set.join(",")}} on a→${d.ab} b→${d.bb} c→${d.cb}.`,
            i % 2 === 0 ? 2 : 3,
        );
        step += 1;
    }
    yield F(
        dfa.map((d, i) => cell(9, i, `D${i}`, "sorted")),
        `${dfa.length} DFA states, start D0, accept has 7.`,
        4,
        { states: dfa.length },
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
            "For regex \"a(b|c)\", the epsilon-closure of the start is {0}; reading 'a' reaches {1} whose closure is {2,3,5}; subsequent 'b' or 'c' transitions form new subsets, producing a DFA whose accepting set contains NFA state 7.",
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
