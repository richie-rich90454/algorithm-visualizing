/**
 * qbf-dpll.ts – QBF DPLL
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A quantified Boolean formula (QBF) adds universal and existential
 * quantifiers in front of a Boolean formula. This module decides a small QBF
 * in prenex CNF with a DPLL-style search. Variables are branched in prefix
 * order. When a clause is falsified the branch is pruned; when every clause is
 * satisfied the branch succeeds. Leaves are combined by the quantifier of the
 * variable just branched on: an existential variable needs one true branch, a
 * universal variable needs both.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · m) worst – every assignment may be visited
 *   Space: O(n) for the assignment stack plus the clause list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows its quantifier and current value.
 *   - Clause cells show whether a clause is satisfied, open, unit, or falsified.
 *   - The branching variable is YELLOW (comparing); falsified clauses are RED.
 *   - Satisfied clauses and the final verdict turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Universal branching is AND, existential branching is OR.
 *   - Clause pruning is the same idea as in propositional DPLL.
 *   - QBF is PSPACE-complete in general, so the exponential bound is expected.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface Quantifier {
    variable: string;
    kind: "exists" | "forall";
}

export interface QbfInput {
    prefix?: Quantifier[];
    clauses?: number[][];
}

/** ∃x ∀y ∃z with a small satisfiable clause set. */
export const DEFAULT_PREFIX: Quantifier[] = [
    { variable: "x", kind: "exists" },
    { variable: "y", kind: "forall" },
    { variable: "z", kind: "exists" },
];

export const DEFAULT_CLAUSES: number[][] = [
    [1, 2, 3],
    [-1, -2, 3],
    [1, -2, -3],
];

type ClauseStatus = "sat" | "unsat" | "unit" | "open";

function normalize(input: QbfInput): { prefix: Quantifier[]; clauses: number[][] } {
    const prefix =
        Array.isArray(input.prefix) && input.prefix.length > 0
            ? input.prefix.map((q) => ({
                  variable: q.variable,
                  kind: q.kind === "forall" ? ("forall" as const) : ("exists" as const),
              }))
            : DEFAULT_PREFIX.map((q) => ({ ...q }));
    const limit = prefix.length;
    const clauses =
        Array.isArray(input.clauses) && input.clauses.length > 0
            ? input.clauses
                  .map((clause) =>
                      clause.filter(
                          (lit) => Number.isInteger(lit) && lit !== 0 && Math.abs(lit) <= limit,
                      ),
                  )
                  .filter((clause) => clause.length > 0)
            : DEFAULT_CLAUSES.map((clause) => [...clause]);
    return { prefix, clauses };
}

function clauseStatus(
    clause: number[],
    assign: Record<string, boolean>,
    prefix: Quantifier[],
): ClauseStatus {
    let unassigned = 0;
    for (const lit of clause) {
        const variable = prefix[Math.abs(lit) - 1]?.variable;
        if (variable === undefined) continue;
        const value = assign[variable];
        if (value === undefined) {
            unassigned += 1;
            continue;
        }
        const literalTrue = lit > 0 ? value : !value;
        if (literalTrue) return "sat";
    }
    if (unassigned === 0) return "unsat";
    if (unassigned === 1) return "unit";
    return "open";
}

/** Decide the QBF truth value with plain recursive DPLL. */
export function qbfEvaluate(input: QbfInput): boolean {
    const { prefix, clauses } = normalize(input);
    const assign: Record<string, boolean> = {};
    const rec = (depth: number): boolean => {
        const statuses = clauses.map((clause) => clauseStatus(clause, assign, prefix));
        if (statuses.includes("unsat")) return false;
        if (statuses.every((status) => status === "sat")) return true;
        if (depth >= prefix.length) return false;
        const q = prefix[depth] as Quantifier;
        assign[q.variable] = true;
        const whenTrue = rec(depth + 1);
        assign[q.variable] = false;
        const whenFalse = rec(depth + 1);
        delete assign[q.variable];
        return q.kind === "exists" ? whenTrue || whenFalse : whenTrue && whenFalse;
    };
    return rec(0);
}

function literalLabel(lit: number, prefix: Quantifier[]): string {
    const variable = prefix[Math.abs(lit) - 1]?.variable ?? `v${Math.abs(lit)}`;
    return lit > 0 ? variable : `¬${variable}`;
}

function makeEntities(
    prefix: Quantifier[],
    clauses: number[][],
    assign: Record<string, boolean>,
    current: string,
    currentValue: boolean | null,
): VisualEntity[] {
    const cells: VisualEntity[] = prefix.map((q, index) => {
        const value = assign[q.variable];
        const isCurrent = q.variable === current;
        const state: EntityState = isCurrent
            ? "comparing"
            : value !== undefined
              ? "highlight"
              : "idle";
        return {
            id: `var-${q.variable}`,
            type: "cell" as const,
            label: `${q.variable} ${q.kind === "forall" ? "∀" : "∃"}${isCurrent && currentValue !== null ? `=${currentValue ? "T" : "F"}` : value !== undefined ? `=${value ? "T" : "F"}` : ""}`,
            value: value === undefined ? "?" : value ? "T" : "F",
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, variable: q.variable, quantifier: q.kind },
        };
    });
    clauses.forEach((clause, index) => {
        const status = clauseStatus(clause, assign, prefix);
        cells.push({
            id: `clause-${index}`,
            type: "cell" as const,
            label: `C${index + 1}: ${clause.map((lit) => literalLabel(lit, prefix)).join("∨")} → ${status}`,
            value: status,
            state:
                status === "unsat"
                    ? "error"
                    : status === "sat"
                      ? "sorted"
                      : status === "unit"
                        ? "comparing"
                        : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, status },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { prefix, clauses } = normalize((input as QbfInput | null) ?? {});
    let step = 0;

    const emit = (
        assign: Record<string, boolean>,
        current: string,
        currentValue: boolean | null,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(prefix, clauses, assign, current, currentValue),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { depth: Object.keys(assign).length, ...extra },
        };
        step += 1;
        return frame;
    };

    const assign: Record<string, boolean> = {};

    function* evaluate(
        depth: number,
        current: string,
        currentValue: boolean | null,
    ): Generator<VisualFrame, boolean, unknown> {
        const statuses = clauses.map((clause) => clauseStatus(clause, assign, prefix));
        if (statuses.includes("unsat")) {
            yield emit(
                assign,
                current,
                currentValue,
                "A clause is falsified – prune this branch.",
                1,
                {
                    result: false,
                },
            );
            return false;
        }
        if (statuses.every((status) => status === "sat")) {
            yield emit(
                assign,
                current,
                currentValue,
                "All clauses are satisfied – this branch is true.",
                2,
                {
                    result: true,
                },
            );
            return true;
        }
        if (depth >= prefix.length) {
            yield emit(
                assign,
                current,
                currentValue,
                "No variables remain and a clause is still open – false.",
                1,
                {
                    result: false,
                },
            );
            return false;
        }

        const q = prefix[depth] as Quantifier;
        assign[q.variable] = true;
        yield emit(
            assign,
            q.variable,
            true,
            `Try ${q.variable} = true (${q.kind === "forall" ? "∀" : "∃"}).`,
            3,
            {
                variable: q.variable,
                value: true,
            },
        );
        const whenTrue = yield* evaluate(depth + 1, q.variable, true);
        yield emit(assign, q.variable, true, `${q.variable} = true returned ${whenTrue}.`, 4, {
            variable: q.variable,
            branch: "true",
            result: whenTrue,
        });

        assign[q.variable] = false;
        yield emit(assign, q.variable, false, `Try ${q.variable} = false.`, 5, {
            variable: q.variable,
            value: false,
        });
        const whenFalse = yield* evaluate(depth + 1, q.variable, false);
        yield emit(assign, q.variable, false, `${q.variable} = false returned ${whenFalse}.`, 4, {
            variable: q.variable,
            branch: "false",
            result: whenFalse,
        });

        delete assign[q.variable];
        const combined = q.kind === "exists" ? whenTrue || whenFalse : whenTrue && whenFalse;
        yield emit(
            assign,
            q.variable,
            null,
            `${q.kind === "exists" ? "∃" : "∀"}${q.variable}: ${whenTrue} ${q.kind === "exists" ? "OR" : "AND"} ${whenFalse} = ${combined}.`,
            6,
            { variable: q.variable, result: combined },
        );
        return combined;
    }

    yield emit(assign, "", null, "Start: read the quantifier prefix and the clause set.", 0, {
        variables: prefix.length,
        clauses: clauses.length,
    });

    const result = yield* evaluate(0, "", null);

    yield emit(
        assign,
        "",
        null,
        result ? "Done: the QBF evaluates to true." : "Done: the QBF evaluates to false.",
        7,
        { result },
    );
}

const module: AlgorithmModule = {
    id: "qbf-dpll",
    name: "QBF DPLL",
    category: "searching",
    complexity: { time: "O(2^n · m)", space: "O(n)" },
    defaultInput: { prefix: DEFAULT_PREFIX, clauses: DEFAULT_CLAUSES },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the quantifier prefix and the CNF clauses",
        "if some clause is falsified: prune this branch (return false)",
        "if all clauses are satisfied: this branch is true",
        "pick the next variable in prefix order and try value true",
        "record the true branch's result (∃ needs one, ∀ needs both)",
        "try value false and record its result",
        "combine: ∃ is OR of the branches, ∀ is AND of the branches",
        "done: report whether the QBF evaluates to true",
    ],
    education: {
        intuition:
            "A QBF is a game: an existential player picks a value, then a universal player replies, and so on. Deciding it means exploring that game tree. Clause pruning cuts branches that can no longer work, and the quantifier of the variable being branched on decides how the two child results are combined – a choice for ∃, a requirement for ∀.",
        invariants: [
            "Every assignment on the recursion stack agrees with the prefix order.",
            "A pruned branch has at least one falsified clause under its partial assignment.",
            "The returned value of a subtree is the correct truth value of the remaining quantified formula under the current assignment.",
        ],
        correctness:
            "The recursion mirrors the semantics of quantifiers. At a leaf, either a clause is falsified (false) or every clause is satisfied (true). For the next variable, the formula ∃v·F is true exactly when one branch is true, and ∀v·F is true exactly when both branches are true. Combining the child results by the quantifier therefore computes the exact truth value by structural induction.",
        complexityRationale:
            "The recursion has at most 2^n leaves and each node scans m clauses, so the worst case is O(2^n · m). The assignment stack is O(n) and the formula is stored once.",
        uses: [
            "Hardware and protocol verification with quantified specifications",
            "Planning and synthesis problems that alternate choices and adversaries",
            "Teaching the gap between NP (SAT) and PSPACE (QBF)",
        ],
        references: [
            "Biere, The complexity of propositional quantified boolean formulas, 1979",
            "Cadoli, Schaerf, Tarsi, and Giovanardi, SAT and QBF algorithms survey",
            "Kleine Büning and Bubeck, Theory of Quantified Boolean Formulas",
        ],
        workedExample:
            "For ∃x ∀y ∃z over (x∨y∨z) ∧ (¬x∨¬y∨z) ∧ (x∨¬y∨¬z): choosing x = false leaves clauses (y∨z) and (¬y∨¬z). For y = true pick z = false; for y = false pick z = true. Both universal choices succeed, so the formula is true. Choosing x = true instead fails when y = true, because z would have to be both true and false.",
    },
};

export default module;
