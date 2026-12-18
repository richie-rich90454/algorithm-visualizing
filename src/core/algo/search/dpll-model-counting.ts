/**
 * dpll-model-counting.ts – DPLL Model Counting (#SAT)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the satisfying assignments of a CNF formula with a DPLL-style
 * search. A partial assignment is extended by unit propagation; when no unit
 * applies, the variable that occurs most often in the unresolved clauses is
 * branched on and the two branches are summed. A falsified clause kills the
 * branch with zero models, while a branch where every clause is satisfied
 * contributes 2^(unassigned variables), because the free variables may take
 * any value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · m) worst case for n variables and m clauses
 *   Space: O(n + m) for the assignment and recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Satisfied clauses are GREEN (sorted); falsified clauses are RED (error).
 *   - Unit clauses are YELLOW (comparing).
 *   - The clause that forced a decision is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: it counts every satisfying assignment and no others.
 *   - Unit propagation is sound for counting, not just for SAT.
 *   - Exponential in the worst case; component decomposition is the usual
 *     next optimization.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Assignment = Map<number, boolean>;
type ClauseState = "satisfied" | "falsified" | "unit" | "unresolved";

/** Human-readable form of a clause, e.g. (x1 ∨ ¬x2). */
function clauseLabel(clause: number[]): string {
    return clause.map((literal) => (literal > 0 ? `x${literal}` : `¬x${-literal}`)).join("∨");
}

/** Classify a clause under a partial assignment. */
function clauseStatus(clause: number[], assignment: Assignment): ClauseState {
    let unassigned = 0;
    for (const literal of clause) {
        const value = assignment.get(Math.abs(literal));
        if (value === undefined) {
            unassigned += 1;
        } else if (literal > 0 === value) {
            return "satisfied";
        }
    }
    if (unassigned === 0) {
        return "falsified";
    }
    if (unassigned === 1) {
        return "unit";
    }
    return "unresolved";
}

/** The single unassigned literal of a unit clause, if it is one. */
function unitLiteral(clause: number[], assignment: Assignment): number | null {
    for (const literal of clause) {
        if (assignment.get(Math.abs(literal)) === undefined) {
            return literal;
        }
    }
    return null;
}

/** Pick the variable with the most occurrences in unresolved clauses. */
function chooseVariable(
    clauses: number[][],
    assignment: Assignment,
    variables: number,
): { variable: number; occurrences: number } | null {
    const counts = new Map<number, number>();
    for (const clause of clauses) {
        if (clauseStatus(clause, assignment) === "satisfied") {
            continue;
        }
        for (const literal of clause) {
            const variable = Math.abs(literal);
            if (assignment.get(variable) !== undefined) {
                continue;
            }
            counts.set(variable, (counts.get(variable) ?? 0) + 1);
        }
    }

    let best: number | null = null;
    let bestCount = 0;
    for (let variable = 1; variable <= variables; variable += 1) {
        const count = counts.get(variable) ?? 0;
        if (count > bestCount) {
            best = variable;
            bestCount = count;
        }
    }
    return best === null ? null : { variable: best, occurrences: bestCount };
}

/**
 * Build the clause cells for a frame.
 *
 * @param clauses The CNF clauses.
 * @param assignment The current partial assignment.
 * @param focus Optional clause index to spotlight.
 */
function makeClauseCells(clauses: number[][], assignment: Assignment, focus = -1): VisualEntity[] {
    return clauses.map((clause, index) => {
        const status = clauseStatus(clause, assignment);
        let state: EntityState =
            status === "satisfied"
                ? "sorted"
                : status === "falsified"
                  ? "error"
                  : status === "unit"
                    ? "comparing"
                    : "idle";
        if (index === focus) {
            state = "pivot";
        }
        return {
            id: `clause-${index}`,
            type: "cell" as const,
            label: `(${clauseLabel(clause)})`,
            value: clause.length,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { clause: index, status },
        };
    });
}

/**
 * The DPLL Model Counting generator.
 *
 * @param input `{ variables: number, clauses: number[][] }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { variables?: number; clauses?: number[][] } | null) ?? {};
    const clauses = Array.isArray(task.clauses)
        ? task.clauses.filter((clause) => Array.isArray(clause)).map((clause) => [...clause])
        : [
              [1, -2],
              [2, 3],
              [-1, -3],
              [-1, -2],
          ];
    const maxVariable = clauses.reduce(
        (max, clause) => clause.reduce((inner, literal) => Math.max(inner, Math.abs(literal)), max),
        0,
    );
    const variables =
        typeof task.variables === "number" && task.variables > 0
            ? Math.max(Math.floor(task.variables), maxVariable)
            : maxVariable;

    let step = 0;

    const assignmentLabel = (assignment: Assignment): string =>
        [...assignment.entries()]
            .sort((a, b) => a[0] - b[0])
            .map(([variable, value]) => `x${variable}=${value ? "T" : "F"}`)
            .join(" ");

    const frame = (
        assignment: Assignment,
        description: string,
        codeLineNumber: number,
        focus = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeClauseCells(clauses, assignment, focus),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { assigned: assignmentLabel(assignment), ...extra },
    });

    function* count(
        assignment: Assignment,
        depth: number,
    ): Generator<VisualFrame, number, unknown> {
        const statuses = clauses.map((clause) => clauseStatus(clause, assignment));

        const falsified = statuses.findIndex((status) => status === "falsified");
        if (falsified >= 0) {
            yield frame(
                assignment,
                `Clause ${falsified} is falsified – this branch has 0 models.`,
                1,
                falsified,
                {
                    depth,
                },
            );
            return 0;
        }

        if (statuses.every((status) => status === "satisfied")) {
            const remaining = Math.max(0, variables - assignment.size);
            const add = 2 ** remaining;
            yield frame(
                assignment,
                `Every clause is satisfied – ${remaining} free variable(s) give ${add} models.`,
                2,
                -1,
                { depth, add },
            );
            return add;
        }

        const unitIndex = statuses.findIndex((status) => status === "unit");
        if (depth === 0 || unitIndex >= 0) {
            yield frame(
                assignment,
                unitIndex >= 0
                    ? `Clause ${unitIndex} is a unit clause.`
                    : "No unit clause right now.",
                3,
                unitIndex,
                { depth },
            );
        }
        if (unitIndex >= 0) {
            const clause = clauses[unitIndex];
            const literal = clause ? unitLiteral(clause, assignment) : null;
            if (literal !== null) {
                const variable = Math.abs(literal);
                const value = literal > 0;
                assignment.set(variable, value);
                yield frame(
                    assignment,
                    `Unit clause ${unitIndex} forces x${variable}=${value ? "true" : "false"}.`,
                    3,
                    unitIndex,
                    { depth },
                );
                const sub = yield* count(assignment, depth + 1);
                assignment.delete(variable);
                return sub;
            }
        }

        const choice = chooseVariable(clauses, assignment, variables);
        if (choice === null) {
            yield frame(assignment, "No unassigned variable left in an unresolved clause.", 4, -1, {
                depth,
            });
            return 0;
        }
        const variable = choice.variable;
        yield frame(
            assignment,
            `Branch heuristic: x${variable} occurs ${choice.occurrences} time(s) in unresolved clauses.`,
            4,
            -1,
            { depth, occurrences: choice.occurrences },
        );

        assignment.set(variable, true);
        yield frame(assignment, `Branch: x${variable}=true.`, 5, -1, { depth });
        const withTrue = yield* count(assignment, depth + 1);
        assignment.delete(variable);

        assignment.set(variable, false);
        yield frame(assignment, `Branch: x${variable}=false.`, 5, -1, { depth });
        const withFalse = yield* count(assignment, depth + 1);
        assignment.delete(variable);

        return withTrue + withFalse;
    }

    yield frame(
        new Map(),
        `Counting models of ${clauses.length} clause(s) over ${variables} variable(s).`,
        0,
    );
    const total = yield* count(new Map(), 0);
    yield frame(new Map(), `Done: ${total} satisfying assignment(s).`, 6, -1, {
        modelCount: total,
    });
}

/** The DPLL Model Counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "dpll-model-counting",
    name: "DPLL Model Counting",
    category: "searching",
    complexity: { time: "O(2^n · m)", space: "O(n + m)" },
    defaultInput: {
        variables: 3,
        clauses: [
            [1, -2],
            [2, 3],
            [-1, -3],
            [-1, -2],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: count(assignment) over the CNF formula",
        "if some clause is falsified: this branch has 0 models; return 0",
        "if every clause is satisfied: add 2^(unassigned variables) models",
        "if a unit clause exists: set its literal true and recurse",
        "otherwise pick the variable with the most occurrences in unresolved clauses",
        "recurse with it true, then with it false; add both counts",
        "done: return the total number of satisfying assignments",
    ],
    education: {
        intuition:
            "Count models by walking the same search tree a SAT solver would, but never stop at the first solution. Fix forced literals, simplify, and when a choice remains split on the most frequent variable and add the counts from both sides. A satisfied formula with free variables represents many models at once.",
        invariants: [
            "Every assignment reaching a leaf either falsifies a clause or satisfies all of them.",
            "Unit assignments preserve the model count.",
            "The returned count equals the number of models of the original formula.",
        ],
        correctness:
            "A falsified clause admits no completion, so that branch contributes zero. If every clause is satisfied, any values for the unassigned variables still satisfy the formula, giving exactly 2^r completions. A unit literal is true in every model of the current formula, so forcing it does not change the count. Branching on a variable partitions the models into two disjoint sets, so summing the branches is exact; the most-frequent-variable rule only changes the order, not the result.",
        complexityRationale:
            "In the worst case the recursion branches on every variable, visiting up to 2^n assignments, and each node scans m clauses, for O(2^n · m). Unit propagation and the most-frequent-variable heuristic usually prune heavily. The assignment and recursion stack need O(n) space and the clause list O(m).",
        uses: [
            "Probabilistic reasoning and weighted model counting",
            "Reliability analysis of Boolean systems",
            "Verifying the solution space of small specifications",
        ],
        references: [
            "Davis, Putnam, Logemann, and Loveland, A machine program for theorem-proving, 1962",
            "Gomes, Sabharwal, and Selman, Model counting, Handbook of Satisfiability, 2008",
            "Biere, Heule, van Maaren, and Walsh, Handbook of Satisfiability",
        ],
        workedExample:
            "For (x1 ∨ ¬x2) ∧ (x2 ∨ x3) ∧ (¬x1 ∨ ¬x3) ∧ (¬x1 ∨ ¬x2), branching x1=true forces x3=false and x2=true, which falsifies the last clause. The branch x1=false forces x2=false and x3=true, satisfying everything with no free variables. One of the eight assignments satisfies the formula.",
    },
};

export default module;
