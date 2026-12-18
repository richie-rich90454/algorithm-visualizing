/**
 * horn-sat.ts – Horn-SAT by Unit Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Horn clause has at most one positive literal, so it reads as an
 * implication: the negative literals are the antecedents and the positive one
 * is the head. Starting from the facts (unit positive clauses), the algorithm
 * repeatedly sets a head true when all of its antecedents are true. A clause
 * with no head and all antecedents true is a contradiction. If a full pass adds
 * nothing, the current assignment satisfies every clause. Horn formulas are
 * decided in linear time by this propagation alone, with no branching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(v · c) – at most v variables propagate, each pass scans c clauses
 *   Space: O(v) – one truth value per variable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are variables labeled with their current truth value.
 *   - The clause under inspection is PINK (highlight).
 *   - A variable forced true turns GREEN; a contradiction turns RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound and complete for Horn formulas.
 *   - The all-false assignment plus forced trues is a minimal model.
 *   - No backtracking: propagation alone decides satisfiability.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * The Horn-SAT generator.
 *
 * @param input The formula: `{ variables?, clauses? }`, where a literal is a
 * signed variable number and clauses are arrays of literals.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { variables?: number; clauses?: number[][] } | null) ?? {};
    const fallback: number[][] = [[1], [-1, 2], [-2, 3], [-1, -4]];
    const requested = Array.isArray(task.clauses)
        ? task.clauses.filter((c) => Array.isArray(c))
        : fallback;
    const isHorn = requested.every((clause) => clause.filter((literal) => literal > 0).length <= 1);
    const clauses = isHorn ? requested : fallback;
    const maxLiteral = Math.max(1, ...clauses.flat().map((literal) => Math.abs(literal)));
    const variables =
        typeof task.variables === "number" && task.variables > 0
            ? Math.max(Math.floor(task.variables), maxLiteral)
            : maxLiteral;

    const assignment: boolean[] = new Array<boolean>(variables + 1).fill(false);
    let step = 0;
    let propagated = 0;

    const makeCells = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        Array.from({ length: variables }, (_, index) => {
            const variable = index + 1;
            const value = assignment[variable] ?? false;
            return {
                id: `cell-${variable}`,
                type: "cell" as const,
                label: `x${variable}=${value ? 1 : 0}`,
                value: value ? 1 : 0,
                state:
                    states.get(variable) ??
                    (value ? ("sorted" as EntityState) : ("idle" as EntityState)),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, variable, value: value ? 1 : 0 },
            };
        });

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            variables,
            assignment: assignment.slice(1).map((value) => (value ? 1 : 0)),
            propagated,
            ...extra,
        },
    });

    const show = (): string =>
        assignment
            .slice(1)
            .map((value, index) => `x${index + 1}=${value ? 1 : 0}`)
            .join(" ");

    // Line 0: every variable starts false.
    yield frame(
        0,
        `Start with ${variables} variable(s) false; scan ${clauses.length} Horn clause(s).`,
    );

    // Line 1: apply the facts.
    for (const clause of clauses) {
        if (clause.length === 1 && (clause[0] as number) > 0) {
            const variable = clause[0] as number;
            if (variable <= variables) {
                assignment[variable] = true;
                propagated += 1;
                yield frame(
                    1,
                    `Fact x${variable} is a unit positive clause, so set it true.`,
                    new Map([[variable, "sorted"]]),
                    {
                        phase: "fact",
                        variable,
                    },
                );
            }
        }
    }

    let satisfied: boolean | null = null;
    for (let round = 0; ; round += 1) {
        // Line 2: one full scan of the formula.
        yield frame(2, `Round ${round + 1}: scan every clause for a forced head.`, new Map(), {
            phase: "round",
            round: round + 1,
        });
        let changed = false;

        for (let index = 0; index < clauses.length; index += 1) {
            const clause = clauses[index] as number[];
            const head = clause.find((literal) => literal > 0) ?? null;
            const antecedents = clause.filter((literal) => literal < 0).map((literal) => -literal);
            const allTrue = antecedents.every((variable) => assignment[variable] === true);
            const highlight = new Map<number, EntityState>(
                antecedents.map((variable) => [
                    variable,
                    allTrue ? ("comparing" as EntityState) : ("highlight" as EntityState),
                ]),
            );

            if (head === null) {
                // Line 4: a goal clause with no head.
                if (allTrue) {
                    yield frame(
                        4,
                        `Clause ${index + 1} has no head and all antecedents are true: unsatisfiable.`,
                        highlight,
                        {
                            phase: "contradiction",
                            clause: index,
                            satisfied: false,
                        },
                    );
                    yield frame(
                        6,
                        `Done: the Horn formula is unsatisfiable.`,
                        new Map([[antecedents[0] ?? 1, "swapped"]]),
                        {
                            phase: "done",
                            satisfied: false,
                            solution: null,
                        },
                    );
                    return;
                }
                yield frame(
                    4,
                    `Clause ${index + 1} has no head, but an antecedent is false, so it is not violated.`,
                    highlight,
                    {
                        phase: "goal-check",
                        clause: index,
                    },
                );
                continue;
            }

            if (allTrue && !assignment[head]) {
                // Line 3: force the head true.
                assignment[head] = true;
                changed = true;
                propagated += 1;
                yield frame(
                    3,
                    `Clause ${index + 1}: all antecedents hold, so set x${head} true.`,
                    new Map([[head, "sorted"]]),
                    {
                        phase: "propagate",
                        clause: index,
                        variable: head,
                    },
                );
            }
        }

        // Line 5: a pass with no propagation is a fixpoint.
        if (!changed) {
            satisfied = true;
            yield frame(
                5,
                `No clause forced a new variable; the assignment ${show()} is a model.`,
                new Map(),
                {
                    phase: "fixpoint",
                },
            );
            break;
        }
    }

    // Line 6: report the model.
    yield frame(6, `Done: satisfied with ${show()}.`, new Map(), {
        phase: "done",
        satisfied,
        solution: assignment.slice(1).map((value) => (value ? 1 : 0)),
    });
}

/** The Horn-SAT module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Horn clauses are implications: if some variables are true, then one more must be true. Start from the facts and keep firing implications until nothing changes or a headless clause becomes violated.",
        invariants: [
            "Every variable set true was forced by a clause whose antecedents were already true.",
            "Variables never switch from true back to false.",
        ],
        correctness:
            "The final assignment satisfies every clause: a headed clause with all antecedents true would have set its head, and a headless clause with all antecedents true would have reported a contradiction. Since each true variable is forced, if a model exists it agrees with every forced value, so a contradiction means no model exists.",
        complexityRationale:
            "Each variable becomes true at most once, so there are at most v propagation rounds, and each round scans c clauses: O(v times c). The assignment array is the only storage, O(v).",
        uses: [
            "Datalog rule evaluation",
            "Type-inference constraints with implication shapes",
            "Teaching unit propagation inside SAT solvers",
        ],
        references: [
            "Dowling and Gallier, Linear-Time Algorithms for Testing the Satisfiability of Propositional Horn Formulae, 1984",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 7",
        ],
        workedExample:
            "Clauses [1], [-1, 2], [-2, 3] start with x1 true from the fact, then force x2 and x3. A goal clause [-1, -4] is checked next: x1 is true but x4 is false, so it is not violated, and the model is x1 = x2 = x3 = 1, x4 = 0.",
    },
    id: "horn-sat",
    name: "Horn-SAT",
    category: "searching",
    complexity: { time: "O(v · c)", space: "O(v)" },
    defaultInput: { variables: 4, clauses: [[1], [-1, 2], [-2, 3], [-1, -4]] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every variable false and no facts applied",
        "set each fact (a unit positive clause) to true",
        "repeat: scan every clause in the formula",
        "if its negative literals are all true and it has a positive head: set the head true",
        "if its negative literals are all true and it has no head: report unsatisfiable",
        "stop when a full scan forces no new variable",
        "done: report the assignment or unsatisfiable",
    ],
};

export default module;
