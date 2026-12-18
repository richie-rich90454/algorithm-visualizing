/**
 * dpll-t-smt-search.ts – DPLL(T) SMT Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Satisfiability Modulo Theories extends SAT with a theory solver. The boolean
 * core decides truth values for atoms, and after every assignment the theory
 * checks whether the true atoms are consistent. Here the theory is difference
 * logic: an atom such as a means x - y ≤ 2, which becomes a weighted edge in a
 * constraint graph. A negative cycle proves the assignment impossible, so the
 * search backtracks even when every clause is still satisfiable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · (c + n·v)) – 2^n boolean assignments, c clauses, v variables
 *   Space: O(n + c) – the assignment trail plus the constraint graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The atom just assigned is YELLOW (comparing).
 *   - A theory conflict turns the culprit atom RED (error).
 *   - A falsified clause also turns the atom RED (error).
 *   - A satisfying assignment turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A formula can be boolean-satisfiable and still theory-unsatisfiable.
 *   - Difference logic is decided by negative-cycle detection, a polynomial
 *     theory check, which is why SMT is often easier than raw SAT.
 *   - The search is complete: every atom gets both truth values.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const ATOMS = ["a", "b"];
const DEFAULT_CLAUSES = [
    [1, 2],
    [-1, 2],
];

/** Atom a means x - y ≤ 2; atom b means y - x ≤ -3. Together they clash. */
const CONSTRAINTS: Record<string, { from: string; to: string; bound: number }> = {
    a: { from: "y", to: "x", bound: 2 },
    b: { from: "x", to: "y", bound: -3 },
};

function atomName(literal: number): string {
    return ATOMS[Math.abs(literal) - 1] ?? "?";
}

function literalValue(literal: number, assign: Map<string, boolean>): boolean | undefined {
    const value = assign.get(atomName(literal));
    if (value === undefined) return undefined;
    return literal > 0 ? value : !value;
}

function makeCells(
    assign: Map<string, boolean>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return ATOMS.map((atom) => ({
        id: `cell-${atom}`,
        type: "cell" as const,
        label: assign.has(atom) ? `${atom}=${assign.get(atom) === true ? "T" : "F"}` : `${atom}=?`,
        value: assign.has(atom) ? 1 : 0,
        state: states.get(atom) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { atom, value: assign.get(atom) ?? false },
    }));
}

interface TheoryEdge {
    from: string;
    to: string;
    weight: number;
    atom: string;
}

function theoryEdges(assign: Map<string, boolean>): TheoryEdge[] {
    const edges: TheoryEdge[] = [];
    for (const [atom, value] of assign) {
        if (!value) continue;
        const constraint = CONSTRAINTS[atom];
        if (constraint !== undefined) {
            edges.push({
                from: constraint.from,
                to: constraint.to,
                weight: constraint.bound,
                atom,
            });
        }
    }
    return edges;
}

/**
 * Bellman-Ford negative-cycle detection on the difference-constraint graph.
 *
 * @returns The atom on a relaxable edge of a negative cycle, or null.
 */
function theoryConflict(assign: Map<string, boolean>): string | null {
    const edges = theoryEdges(assign);
    const variables = ["x", "y"];
    const distance: Record<string, number> = { x: 0, y: 0 };

    for (let round = 0; round < variables.length - 1; round += 1) {
        for (const edge of edges) {
            const candidate = (distance[edge.from] ?? 0) + edge.weight;
            if (candidate < (distance[edge.to] ?? 0)) distance[edge.to] = candidate;
        }
    }
    for (const edge of edges) {
        if ((distance[edge.from] ?? 0) + edge.weight < (distance[edge.to] ?? 0)) return edge.atom;
    }
    return null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { clauses?: number[][] } | null) ?? {};
    const clauses =
        Array.isArray(task.clauses) && task.clauses.length > 0
            ? task.clauses.filter(
                  (clause) =>
                      Array.isArray(clause) &&
                      clause.every(
                          (literal) => Math.abs(literal) >= 1 && Math.abs(literal) <= ATOMS.length,
                      ),
              )
            : DEFAULT_CLAUSES;
    const usableClauses = clauses.length > 0 ? clauses : DEFAULT_CLAUSES;

    let step = 0;
    let decisions = 0;
    let theoryChecks = 0;
    let conflicts = 0;

    const emit = (
        assign: Map<string, boolean>,
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(assign, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                decisions,
                theoryChecks,
                conflicts,
                assignment: [...assign.entries()].map(([atom, value]) => `${atom}=${value}`),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    function* search(assign: Map<string, boolean>): Generator<VisualFrame, boolean, unknown> {
        // Build and show the difference-constraint graph, then test it.
        theoryChecks += 1;
        const edges = theoryEdges(assign);
        yield emit(
            assign,
            new Map(),
            edges.length === 0
                ? "Theory graph is empty; no constraint is active yet."
                : `Theory graph: ${edges.map((edge) => `${edge.from} → ${edge.to} (${edge.weight}) via ${edge.atom}`).join(", ")}.`,
            2,
            { edges: edges.map((edge) => `${edge.from}->${edge.to}:${edge.weight}`) },
        );

        const culprit = theoryConflict(assign);
        if (culprit !== null) {
            conflicts += 1;
            yield emit(
                assign,
                new Map([[culprit, "error"]]),
                `Negative cycle detected: the true atoms contradict each other, so backtrack.`,
                3,
                { conflict: "theory", culprit },
            );
            return false;
        }

        const falsified = usableClauses.find((clause) =>
            clause.every((literal) => literalValue(literal, assign) === false),
        );
        if (falsified !== undefined) {
            conflicts += 1;
            const atomsInClause = [...new Set(falsified.map(atomName))];
            yield emit(
                assign,
                new Map(atomsInClause.map((atom) => [atom, "error"] as [string, EntityState])),
                `Clause (${falsified.map((literal) => `${literal > 0 ? "" : "¬"}${atomName(literal)}`).join(" ∨ ")}) is falsified, so backtrack.`,
                4,
                {
                    conflict: "boolean",
                    clause: falsified.map(
                        (literal) => `${literal > 0 ? "" : "¬"}${atomName(literal)}`,
                    ),
                },
            );
            return false;
        }

        const allSatisfied = usableClauses.every((clause) =>
            clause.some((literal) => literalValue(literal, assign) === true),
        );
        if (allSatisfied) {
            yield emit(
                assign,
                new Map(
                    [...assign.keys()].map((atom) => [atom, "sorted"] as [string, EntityState]),
                ),
                `All clauses hold and the theory is consistent: SAT with ${[...assign.entries()].map(([atom, value]) => `${atom}=${value ? "T" : "F"}`).join(", ")}.`,
                5,
                { satisfiable: true },
            );
            return true;
        }

        const next = ATOMS.find((atom) => !assign.has(atom));
        if (next === undefined) return false;

        for (const value of [true, false]) {
            assign.set(next, value);
            decisions += 1;
            yield emit(
                assign,
                new Map([[next, "comparing"]]),
                `Decision ${decisions}: set ${next}=${value ? "T" : "F"}.`,
                1,
                { decision: `${next}=${value}` },
            );
            if (yield* search(assign)) return true;
            assign.delete(next);
        }

        yield emit(
            assign,
            new Map([[next, "highlight"]]),
            `Both values of ${next} failed, so backtrack to the previous atom.`,
            6,
            { backtrack: next },
        );
        return false;
    }

    yield emit(
        new Map(),
        new Map(),
        `DPLL(T) over atoms a, b with clauses ${usableClauses.map((clause) => `(${clause.map((literal) => `${literal > 0 ? "" : "¬"}${atomName(literal)}`).join(" ∨ ")})`).join(" ")}.`,
        0,
        { clauses: usableClauses.map((clause) => clause.join(",")) },
    );

    const satisfiable = yield* search(new Map());

    yield emit(
        new Map(),
        new Map(),
        satisfiable
            ? "Done: the formula is satisfiable modulo the theory."
            : "Done: no assignment satisfies the clauses and the theory, so the formula is unsatisfiable.",
        7,
        { satisfiable },
    );
}

const module: AlgorithmModule = {
    id: "dpll-t-smt-search",
    name: "DPLL(T) SMT Search",
    category: "searching",
    complexity: { time: "O(2^n · (c + n·v))", space: "O(n + c)" },
    defaultInput: {
        clauses: [
            [1, 2],
            [-1, 2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty assignment over atoms a, b",
        "pick an unassigned atom and decide its truth value",
        "build the difference-constraint graph from true atoms",
        "if a negative cycle exists: theory conflict, backtrack",
        "if a clause is falsified: boolean conflict, backtrack",
        "if every clause is satisfied and the theory is consistent: return SAT",
        "if no value of the next atom succeeds: backtrack to the previous one",
        "done: report SAT with a model, or UNSAT",
    ],
    education: {
        intuition:
            "A SAT solver only sees boolean atoms; an SMT solver also knows what those atoms mean. Here an atom stands for a difference constraint, so after each decision the theory checks whether the constraints can all hold at once. If they cannot, the branch dies even though the clauses look fine. This is the central idea of DPLL(T): a boolean search guided by a theory oracle.",
        invariants: [
            "Every atom in the assignment is consistent with the theory or the branch has been abandoned.",
            "The assignment trail contains exactly the decisions on the path from the root.",
            "A negative cycle in the constraint graph certifies that the true atoms are jointly impossible.",
        ],
        correctness:
            "The boolean cases are the usual DPLL reasoning: a falsified clause kills the branch and a fully satisfied formula with a consistent theory is a model. The theory check is sound because a system of difference constraints is feasible exactly when its graph has no negative cycle. Trying both truth values for every atom makes the search complete, so a satisfiable formula is never pruned.",
        complexityRationale:
            "There are 2^n boolean assignments. Each node checks c clauses in O(c) and runs Bellman-Ford on at most n edges over v variables in O(n·v). The total is O(2^n·(c + n·v)), with O(n+c) space for the trail and the graph.",
        uses: [
            "Program verification with arithmetic and array theories",
            "Symbolic execution and test generation",
            "Scheduling and configuration problems with numeric constraints",
        ],
        references: [
            "Nieuwenhuis, Oliveras, and Tinelli, Solving SAT and SAT Modulo Theories, Journal of the ACM, 2006",
            "Barrett, Sebastiani, Seshia, and Tinelli, Satisfiability Modulo Theories, Handbook of Satisfiability, 2009",
        ],
        workedExample:
            "With clauses (a ∨ b) and (¬a ∨ b), the atom a means x - y ≤ 2 and b means y - x ≤ -3. The assignment a = b = true satisfies both clauses, but the two constraints form a negative cycle of weight -1, so the theory rejects it. Trying b = false satisfies nothing, and a = false with b = true is accepted.",
    },
};

export default module;
