/**
 * nelson-oppen.ts – Nelson-Oppen Theory Combination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SMT solvers reason about several theories at once: equality with
 * uninterpreted functions, arithmetic, arrays, and so on. The Nelson-Oppen
 * method combines their decision procedures soundly and completely when each
 * theory is stably infinite and the input is purified so that theories share
 * only variables. Each theory derives equalities between shared variables, the
 * theories exchange those equalities, and the loop repeats until a fixed point
 * or a contradiction appears. This module runs the exchange on a small mixed
 * formula.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · e · E) for k theories, e equalities, E exchanges
 *   Space: O(t + e) terms and equality edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terms being inspected are YELLOW (comparing).
 *   - Terms joined by a shared equality are PINK (visited).
 *   - A disequality that contradicts the equalities is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Complete for the combined theory when each theory is stably infinite.
 *   - The exchange is a fixed point: it stops when no theory derives anything new.
 *   - Purification is what makes equality the only shared language.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const TERMS = ["x", "y", "z", "f(x)", "f(y)", "f(z)"];

interface EqualityEdge {
    from: string;
    to: string;
    label: string;
    kind: "equality" | "disequality" | "arithmetic";
}

function makeNodes(states: Map<string, EntityState>): VisualEntity[] {
    return TERMS.map((term) => ({
        id: `term-${term}`,
        type: "node" as const,
        label: term,
        value: term,
        state: states.get(term) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { term },
    }));
}

function makeEdges(
    edges: EqualityEdge[],
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    return edges.map((edge) => ({
        id: `edge-${edge.from}-${edge.to}-${edge.label}`,
        sourceId: `term-${edge.from}`,
        targetId: `term-${edge.to}`,
        label: edge.label,
        state:
            states.get(`${edge.from}-${edge.to}`) ??
            (edge.kind === "disequality"
                ? "error"
                : edge.kind === "arithmetic"
                  ? "highlight"
                  : "path"),
        directed: edge.kind === "arithmetic",
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    let step = 0;

    const edges: EqualityEdge[] = [
        { from: "x", to: "y", label: "+1", kind: "arithmetic" },
        { from: "y", to: "z", label: "=", kind: "arithmetic" },
        { from: "f(x)", to: "f(y)", label: "≠", kind: "disequality" },
    ];
    const equalities: [string, string][] = [];
    const disequalities: [string, string][] = [
        ["x", "y"],
        ["f(x)", "f(y)"],
    ];

    const parent = new Map<string, string>(TERMS.map((term) => [term, term]));
    const find = (term: string): string => {
        let root = term;
        while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
        let cursor = term;
        while ((parent.get(cursor) ?? cursor) !== root) {
            const next = parent.get(cursor) ?? root;
            parent.set(cursor, root);
            cursor = next;
        }
        return root;
    };
    const union = (a: string, b: string): boolean => {
        const rootA = find(a);
        const rootB = find(b);
        if (rootA === rootB) return false;
        parent.set(rootB, rootA);
        return true;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | string[][]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(states),
        edges: makeEdges(edges),
        description,
        codeLineNumber,
        layout: "graph",
        meta: {
            equalities: equalities.map((pair) => [...pair]),
            disequalities: disequalities.map((pair) => [...pair]),
            satisfiable: true,
            ...extra,
        },
    });

    yield frame("Mixed literals: x = y + 1, y = z, f(z) = f(y), and f(x) ≠ f(y).", 0);
    step += 1;

    yield frame(
        "Purify: f(x), f(y), and f(z) are uninterpreted terms over the shared variables x, y, z.",
        1,
        new Map([
            ["x", "highlight"],
            ["y", "highlight"],
            ["z", "highlight"],
        ]),
    );
    step += 1;

    union("y", "z");
    equalities.push(["y", "z"]);
    yield frame(
        "Arithmetic derives y = z and contributes it to the shared equalities.",
        2,
        new Map([
            ["y", "comparing"],
            ["z", "comparing"],
        ]),
    );
    step += 1;

    yield frame(
        "Exchange: the equality y = z is handed to the equality theory.",
        3,
        new Map([
            ["y", "visited"],
            ["z", "visited"],
        ]),
    );
    step += 1;

    union("f(y)", "f(z)");
    equalities.push(["f(y)", "f(z)"]);
    edges.push({ from: "f(y)", to: "f(z)", label: "=", kind: "equality" });
    yield frame(
        "Congruence: y = z implies f(y) = f(z).",
        2,
        new Map([
            ["f(y)", "comparing"],
            ["f(z)", "comparing"],
        ]),
    );
    step += 1;

    const xyConsistent = find("x") !== find("y");
    edges.push({ from: "x", to: "y", label: "≠", kind: "disequality" });
    yield frame(
        xyConsistent
            ? "Arithmetic also knows x = y + 1, so x ≠ y; no theory claims x = y."
            : "Conflict: a theory claims x = y but arithmetic refutes it.",
        4,
        new Map([
            ["x", xyConsistent ? "visited" : "error"],
            ["y", xyConsistent ? "visited" : "error"],
        ]),
        { satisfiable: xyConsistent },
    );
    step += 1;

    yield frame(
        "Exchange again: no theory derives a new equality, so the fixed point is reached.",
        5,
        new Map([
            ["x", "visited"],
            ["y", "visited"],
            ["z", "visited"],
            ["f(x)", "visited"],
            ["f(y)", "visited"],
            ["f(z)", "visited"],
        ]),
    );
    step += 1;

    const fxConsistent = find("f(x)") !== find("f(y)");
    yield frame(
        fxConsistent
            ? "Check f(x) ≠ f(y): because x ≠ y, the disequality is consistent."
            : "Conflict: f(x) = f(y) contradicts the given disequality.",
        6,
        new Map([
            ["f(x)", fxConsistent ? "visited" : "error"],
            ["f(y)", fxConsistent ? "visited" : "error"],
        ]),
        { satisfiable: xyConsistent && fxConsistent },
    );
    step += 1;

    yield frame(
        "Done: consistent; the shared equalities are y = z and f(y) = f(z).",
        7,
        new Map(TERMS.map((term) => [term, "visited"] as [string, EntityState])),
    );
}

const module: AlgorithmModule = {
    id: "nelson-oppen",
    name: "Nelson-Oppen Combination",
    category: "searching",
    complexity: { time: "O(k·e·E)", space: "O(t + e)" },
    defaultInput: {},
    visualType: "graph",
    run,
    pseudocode: [
        "start: mixed-theory literals over terms",
        "purify: replace theory-specific subterms with shared variables",
        "each theory derives equalities among shared variables",
        "exchange the derived equalities between theories",
        "if a theory derives an equality the other refutes: report UNSAT",
        "repeat the exchange until no new equality appears",
        "check every disequality against the final equalities",
        "done: report equalities, disequalities, and satisfiability",
    ],
    education: {
        intuition:
            "No single decision procedure understands both arithmetic and uninterpreted functions. Nelson-Oppen lets them cooperate through a tiny shared language: equalities between variables. Each theory reasons in its own domain, announces which shared variables must be equal, and listens for the other theories' announcements. If the union of all announcements is consistent, the mixed formula is satisfiable.",
        invariants: [
            "The shared equalities are implied by every theory's own constraints.",
            "The union-find represents exactly the equalities exchanged so far.",
            "A disequality is refuted only when its two terms are already equal.",
        ],
        correctness:
            "Purification makes every literal belong to one theory, with only variables shared. Soundness follows because each propagated equality is entailed by one theory, hence by the whole formula. Completeness is the Nelson-Oppen theorem: for stably infinite theories, any union of satisfiable theory constraints that agree on all shared equalities has a common model. Running the exchange to a fixed point produces exactly such an agreement, so surviving disequalities certify satisfiability.",
        complexityRationale:
            "There are O(t) terms and O(e) shared equalities. Each exchange round costs the sum of the theories' propagation costs, and the fixed point needs at most O(e) rounds because each round adds at least one equality. The union-find operations are near-constant amortized, so the total is polynomial in the size of the formula.",
        uses: [
            "Combining arithmetic and arrays in SMT solvers",
            "Verifying programs that mix data structures and integer indices",
            "Teaching how modular decision procedures compose",
        ],
        references: [
            "Nelson and Oppen, Simplification by Cooperating Decision Procedures, ACM TOPLAS, 1979",
            "Oppen, Complexity, Convexity and Combinations of Theories, Theoretical Computer Science, 1980",
            "Barrett, Sebastiani, Seshia, and Tinelli, Satisfiability Modulo Theories, Handbook of Satisfiability, Chapter 26",
        ],
        workedExample:
            "With x = y + 1 and y = z, arithmetic announces y = z and the fact x ≠ y. Congruence turns y = z into f(y) = f(z). The disequalities x ≠ y and f(x) ≠ f(y) remain consistent with those equalities, so the formula is satisfiable, for example with y = z = 0 and x = 1.",
    },
};

export default module;
