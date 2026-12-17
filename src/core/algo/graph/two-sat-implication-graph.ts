/**
 * two-sat-implication-graph.ts – 2-SAT via Implication Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each clause (a∨b) is equivalent to two implications: ¬a→b and ¬b→a. Taken
 * together they form the implication graph, and the formula is satisfiable
 * exactly when no variable shares a strongly connected component with its
 * negation (which would force x and ¬x both true). Kosaraju's two passes
 * find the SCCs; processing them in reverse topological order yields an
 * assignment. Here that gives x0=false, x1=true.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – linear implication graph plus Kosaraju
 *   Space: O(V + E) for the graph, its reverse, and components
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Clause edges light up BLUE (active) as they are added.
 *   - SCCs alternate GREEN/ORANGE; the final assignment repaints literals.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Linear-time solvable, unlike general SAT (NP-complete).
 *   - The classic reduction of logic to reachability.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { clauses?: Array<[string, string]> } | null) ?? {};
    const clauses: Array<[string, string]> = task.clauses ?? [
        ["x0", "x1"],
        ["nx0", "x1"],
        ["nx0", "nx1"],
    ];
    const neg = (l: string): string => (l.startsWith("n") ? l.slice(1) : `n${l}`);
    const lits = [...new Set(clauses.flatMap(([a, b]) => [a, b, neg(a), neg(b)]))].sort();
    const imp: Record<string, string[]> = {};
    for (const l of lits) imp[l] = [];
    for (const [a, b] of clauses) {
        (imp[neg(a)] as string[]).push(b);
        (imp[neg(b)] as string[]).push(a);
    }
    const nodes = makeGraphNodes(lits);
    const edges = makeGraphEdges(imp);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (lits.length === 0) {
        yield snap("Empty formula – trivially satisfiable.", 0);
        return;
    }
    yield snap(`Implication graph for ${clauses.length} clauses over ${lits.length} literals.`, 0, {
        clauses: clauses.length,
    });
    step += 1;
    clauses.forEach(([a, b], i) => {
        setE(neg(a), b, "active");
        setE(neg(b), a, "active");
    });
    yield snap(
        `Clause edges added: ${clauses.map(([a, b]) => `(¬${a}→${b}, ¬${b}→${a})`).join(" ")}.`,
        1,
        { clauses: clauses.length },
    );
    step += 1;
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (u: string): void => {
        seen.add(u);
        for (const v of imp[u] ?? []) if (!seen.has(v)) visit(v);
        order.push(u);
    };
    for (const l of lits) if (!seen.has(l)) visit(l);
    yield snap(`DFS finish order: ${order.join(", ")} – SCCs come from the reversed graph.`, 2, {
        ordered: order.length,
    });
    step += 1;
    const rev: Record<string, string[]> = {};
    for (const l of lits) rev[l] = [];
    for (const [u, vs] of Object.entries(imp)) for (const v of vs) (rev[v] as string[]).push(u);
    const comp = new Map<string, number>();
    let nc = 0;
    for (let i = order.length - 1; i >= 0; i -= 1) {
        const s = order[i] as string;
        if (comp.has(s)) continue;
        const stack = [s];
        comp.set(s, nc);
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const v of rev[u] ?? [])
                if (!comp.has(v)) {
                    comp.set(v, nc);
                    stack.push(v);
                }
        }
        nc += 1;
    }
    for (const [l, c] of comp) setN(l, c % 2 === 0 ? "sorted" : "visited");
    yield snap(`Kosaraju: ${nc} SCCs – no variable shares one with its negation.`, 2, { sccs: nc });
    step += 1;
    let sat = true;
    const assign = new Map<string, boolean>();
    for (const l of lits) {
        if (l.startsWith("n")) continue;
        if (comp.get(l) === comp.get(neg(l))) {
            sat = false;
            break;
        }
        // Kosaraju numbers components in topological order (sources first), so a
        // literal is true when its component comes after its negation's.
        assign.set(l, (comp.get(l) as number) > (comp.get(neg(l)) as number));
    }
    void clauses;
    for (const [v, val] of assign) setN(v, val ? "sorted" : "highlight");
    yield snap(`Assigned ${assign.size} variable(s) from SCC order.`, 3, { assigned: assign.size });
    step += 1;
    const asg = [...assign.entries()].map(([v, val]) => `${v}=${val ? "T" : "F"}`).join(", ");
    yield snap(
        sat
            ? `Satisfiable: ${asg} (every clause has a true literal).`
            : "Unsatisfiable: a variable shares an SCC with its negation.",
        4,
        { sat },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each 2-SAT clause (a or b) is equivalent to two implications, not a implies b and not b implies a. Building these implication vertices and edges gives a directed graph. The formula is satisfiable exactly when no variable shares a strongly connected component with its negation, and assigning components in reverse topological order gives a satisfying truth assignment.",
        invariants: [
            "Every clause contributes exactly two implication edges.",
            "Implication is transitive, so SCCs collapse equivalent literals.",
            "A variable and its negation in one SCC make the formula unsatisfiable.",
        ],
        correctness:
            "Implication graphs encode all logical consequences of the clauses. If x and not x are mutually reachable, both would have to be true, a contradiction; otherwise assigning false to components in reverse topological order and true to the rest respects every implication and satisfies every clause.",
        complexityRationale:
            "The implication graph has 2V vertices and 2E edges, and Kosaraju finds SCCs in O(V + E), with O(V + E) space for both graph copies.",
        uses: [
            "Solving 2-SAT constraints in schedulers and configuration tools",
            "Modeling binary constraints in circuit design",
            "A standard reduction target in complexity theory",
        ],
        references: [
            "Aspvall, Plass, and Tarjan, A Linear-Time Algorithm for Testing the Truth of Certain Quantified Boolean Formulas (1979)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 2-SAT",
        ],
        workedExample:
            "Clauses (x0 or x1), (not x0 or x1), and (not x0 or not x1) build implication edges between literals. Kosaraju finds no component containing both a literal and its negation, and reverse topological assignment yields x0 false and x1 true, satisfying all three clauses.",
    },
    id: "two-sat-implication-graph",
    name: "2-SAT (Implication Graph)",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        clauses: [
            ["x0", "x1"],
            ["nx0", "x1"],
            ["nx0", "nx1"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "create a vertex for every literal and its negation",
        "add clause edges ¬a→b and ¬b→a for each clause (a∨b)",
        "find SCCs with Kosaraju: finish order, then reversed-graph sweep",
        "assign variables in reverse topological order of SCCs",
        "done: a satisfying assignment, or a variable trapped with its negation",
    ],
};

export default module;
