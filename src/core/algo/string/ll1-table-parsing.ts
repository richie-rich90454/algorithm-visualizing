/**
 * ll1-table-parsing.ts – LL(1) Parsing.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n)", space: "O(n)"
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { input?: string } | null) ?? {};
    const s = (typeof t.input === "string" ? t.input : "a+a").slice(0, 400);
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
    const toks = (s + "$").split("");
    yield F(
        toks.map((c, i) => cell(0, i, c, "idle")),
        `LL(1) parse "${s}" (E→aG, G→+E|ε).`,
        0,
    );
    step += 1;
    yield F(
        [cell(1, 0, "E→aG", "sorted"), cell(1, 1, "G→+E", "sorted"), cell(1, 2, "G→ε", "sorted")],
        "Table M[E,a], M[G,+], M[G,$] consulted.",
        1,
    );
    step += 1;
    const stack: string[] = ["$", "E"];
    let p = 0,
        ok = true;
    const snap = (): VisualEntity[] =>
        stack.length > 0
            ? stack.map((x, i) => cell(2, i, x, i === stack.length - 1 ? "comparing" : "idle"))
            : [cell(2, 0, "\u2205", "sorted")];
    yield F(snap(), `Stack [${stack.join(" ")}], input "${toks.slice(p).join("")}".`, 2);
    step += 1;
    let guard = 0;
    while (stack.length > 0 && guard < 4 * (toks.length + 1)) {
        guard += 1;
        const top = stack.pop() as string;
        const look = toks[p] as string;
        if (top === look) {
            p += 1;
            yield F(snap(), `Match "${look}".`, 2);
            step += 1;
        } else if (top === "E" && look === "a") {
            stack.push("G");
            stack.push("a");
            yield F(snap(), `Expand "E→aG".`, 2);
            step += 1;
        } else if (top === "G" && look === "+") {
            stack.push("E");
            stack.push("+");
            yield F(snap(), `Expand "G→+E".`, 2);
            step += 1;
        } else if (top === "G" && look === "$") {
            yield F(snap(), "Expand G→ε.", 2);
            step += 1;
        } else {
            ok = false;
            break;
        }
    }
    ok = ok && p === toks.length;
    yield F(
        [cell(3, 0, ok ? "ACCEPT" : "REJECT", ok ? "path" : "swapped")],
        ok ? "Input consumed: ACCEPT." : `Error on "${s}": REJECT.`,
        3,
        { accept: ok },
    );
    step += 1;
    yield F(
        [cell(3, 0, ok ? "ACCEPT" : "REJECT", "sorted")],
        ok ? "LL(1) complete: input consumed: ACCEPT." : "LL(1) complete: parse error: REJECT.",
        4,
        { accept: ok },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "LL(1) parses with a stack and one token of lookahead. A parsing table indexed by (nonterminal, lookahead) says which production to apply; the parser expands nonterminals by pushing their right-hand sides and matches terminals by consuming input.",
        invariants: [
            "The stack plus the unconsumed input represents a leftmost derivation in progress.",
            "The top of the stack is the symbol currently being expanded or matched, and a terminal on top must equal the lookahead to proceed.",
        ],
        correctness:
            "Each table-driven expansion applies a production licensed by the grammar's FIRST and FOLLOW sets for that lookahead, so it follows a valid leftmost derivation. Matching advances the input only when symbols agree; if the stack empties exactly as input ends, the derivation generates the input.",
        complexityRationale:
            "Each token is consumed once and each expansion is an O(1) table lookup, so parsing is O(n) after the table is built; the stack holds at most O(n) symbols, giving O(n) space.",
        uses: [
            "Top-down compilers and interpreters",
            "Recursive-descent parser generators",
            "Validating simple expression grammars",
        ],
        references: [
            "Aho, Lam, Sethi, and Ullman, Compilers: Principles, Techniques, and Tools, Chapter 4",
            "Sipser, Introduction to the Theory of Computation",
        ],
        workedExample:
            "Grammar E→aG, G→+E | epsilon on \"a+a$\": expand E via M[E,a], match 'a', use M[G,+] to push \"+E\", match '+', expand E again, then apply M[G,$] as epsilon; the stack empties with input consumed and the input is accepted.",
    },
    id: "ll1-table-parsing",
    name: "LL(1) Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { input: "a+a" },
    visualType: "grid",
    run,
    pseudocode: [
        "compute first and follow sets for grammar symbols",
        "build parsing table from productions and lookahead",
        "push start symbol onto parsing stack",
        "expand nonterminal using table entry for lookahead",
        "match terminal against current input symbol; advance input on successful terminal match; report acceptance and derivation steps",
    ],
};

export default module;
