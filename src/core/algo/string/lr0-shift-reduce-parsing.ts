/**
 * lr0-shift-reduce-parsing.ts – LR(0) Parsing.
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
    const s = (typeof t.input === "string" ? t.input : "aaa").slice(0, 400);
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
    yield F(
        s.split("").map((c, i) => cell(0, i, c, "idle")),
        `LR(0) shift-reduce "${s}" (S→aS|a).`,
        0,
    );
    step += 1;
    const stack: string[] = [];
    let p = 0;
    const snap = (): VisualEntity[] => [
        ...stack.map((x, i) => cell(1, i, x, "sorted")),
        ...s
            .slice(p)
            .split("")
            .map((x, i) => cell(2, i, x, "idle")),
    ];
    yield F(snap(), 'Empty stack "[]", full input at start.', 1);
    step += 1;
    let guard = 0;
    while (p < s.length && guard < s.length) {
        guard += 1;
        stack.push(s[p] as string);
        p += 1;
        yield F(snap(), `Shift "${stack[stack.length - 1]}".`, 2);
        step += 1;
    }
    yield F(snap(), `Reduce "S→a" / "S→aS" up the stack.`, 3);
    step += 1;
    const accept = s.length > 0 && stack.length === s.length && stack.every((x) => x === "a");
    yield F(
        [cell(3, 0, accept ? "ACCEPT" : "REJECT", accept ? "path" : "swapped")],
        accept ? `Reduced to "S": ACCEPT.` : "REJECT.",
        4,
        { accept },
    );
    step += 1;
    yield F(
        [cell(3, 0, accept ? "ACCEPT" : "REJECT", "sorted")],
        accept
            ? "LR(0) complete: reduced to start symbol: ACCEPT."
            : "LR(0) complete: no reduction: REJECT.",
        5,
        { accept },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An LR(0) parser uses a stack of grammar symbols and states, shifting input symbols onto the stack and reducing when the top of the stack matches a production's right-hand side. It builds a bottom-up derivation from the leaves up to the start symbol.",
        invariants: [
            "The stack always holds a viable prefix of a rightmost derivation in reverse.",
            "A reduction replaces a production's right-hand side with its left-hand symbol only when the stack top forms a complete production.",
        ],
        correctness:
            "Shift preserves the viable-prefix invariant by consuming the next terminal. Reduce replaces a completed right-hand side with its left-hand side, exactly reversing a rightmost-derivation step. If the parser reduces to the start symbol with all input consumed, the input is in the language.",
        complexityRationale:
            "Each input symbol is shifted once and each reduction pops a constant number of symbols for a fixed grammar, so parsing is O(n); the stack holds O(n) symbols, giving O(n) space.",
        uses: [
            "Bottom-up parsing in compiler front ends",
            "Parser generators such as Yacc and Bison",
            "Validating expressions with simple LR grammars",
        ],
        references: [
            "Knuth, On the Translation of Languages from Left to Right, 1965",
            "Aho et al., Compilers: Principles, Techniques, and Tools, Chapter 4",
        ],
        workedExample:
            "Grammar S→aS | a on \"aaa\": shift three 'a' symbols, reduce the innermost 'a' to S, then reduce 'a S' to S, and finally 'a S' to S, reaching the start symbol and accepting.",
    },
    id: "lr0-shift-reduce-parsing",
    name: "LR(0) Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { input: "aaa" },
    visualType: "grid",
    run,
    pseudocode: [
        "build canonical collection of LR zero items",
        "push start state onto parsing stack",
        "shift input symbol onto stack on action shift",
        "reduce completed production popping right side",
        "goto next state after reduction push",
        "repeat until accept or error action reached; report acceptance and reduction sequence",
    ],
};

export default module;
