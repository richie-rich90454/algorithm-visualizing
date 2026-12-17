/**
 * maxsat.ts - MaxSAT by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MaxSAT asks for the assignment that satisfies the largest number of clauses,
 * rather than for an assignment that satisfies all of them. The exact search
 * here assigns variables one at a time and keeps the best count found so far.
 * At every node an optimistic bound counts the clauses that are not yet
 * falsified; if that bound cannot beat the incumbent, the whole subtree is
 * pruned. This is the natural extension of backtracking from decision to
 * optimization.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * m) worst - every assignment is examined in the worst case
 *   Space: O(n + m) - the assignment stack and the clause array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The variable being decided is YELLOW (comparing).
 *   - Satisfied clauses turn GREEN (sorted), falsified clauses turn RED (error).
 *   - A pruned branch is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: the returned count is optimal, unlike local-search MaxSAT.
 *   - The bound is admissible because each open clause may still be satisfied.
 *   - Literals use the 1-based convention: 3 means x3, -3 means NOT x3.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type ClauseStatus = "sat" | "unsat" | "open";

function clauseStatus(clause: number[], assignment: Array<boolean | null>): ClauseStatus {
    let unassigned = 0;
    for (const literal of clause) {
        const value = assignment[Math.abs(literal) - 1];
        if (value === null || value === undefined) {
            unassigned += 1;
            continue;
        }
        if ((literal > 0 && value) || (literal < 0 && !value)) return "sat";
    }
    if (unassigned === 0) return "unsat";
    return "open";
}

function literalLabel(literal: number): string {
    return `${literal > 0 ? "" : "NOT "}x${Math.abs(literal)}`;
}

function makeCells(
    variables: number,
    clauses: number[][],
    assignment: Array<boolean | null>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let v = 0; v < variables; v += 1) {
        const value = assignment[v];
        const id = `var-${v}`;
        cells.push({
            id,
            type: "cell" as const,
            label: `x${v + 1}=${value === null || value === undefined ? "?" : value ? "T" : "F"}`,
            value: value ? 1 : 0,
            state: states.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "variable", index: v },
        });
    }
    clauses.forEach((clause, index) => {
        const status = clauseStatus(clause, assignment);
        const id = `clause-${index}`;
        cells.push({
            id,
            type: "cell" as const,
            label: `(${clause.map(literalLabel).join(" OR ")})`,
            value: status,
            state:
                states.get(id) ??
                (status === "sat" ? "sorted" : status === "unsat" ? "error" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "clause", index },
        });
    });
    return cells;
}

/**
 * The MaxSAT generator.
 *
 * @param input The formula: `{ numVariables, clauses }` with 1-based literals.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numVariables?: number; clauses?: number[][] } | null) ?? {};
    const clauses = Array.isArray(task.clauses)
        ? (task.clauses as number[][])
        : [
              [1, 2],
              [-1, 3],
              [-2, -3],
              [1, -3],
              [2, 4],
              [-4, 1],
          ];
    let inferred = 0;
    for (const clause of clauses) {
        for (const literal of clause) inferred = Math.max(inferred, Math.abs(literal));
    }
    const n = Math.max(
        0,
        Math.min(
            10,
            Math.floor(
                typeof task.numVariables === "number" ? task.numVariables : Math.max(4, inferred),
            ),
        ),
    );

    const assignment: Array<boolean | null> = new Array(n).fill(null);
    let best = -1;
    let bestAssignment: number[] | null = null;

    let step = 0;
    let decisions = 0;
    let prunes = 0;
    let leaves = 0;

    yield {
        stepNumber: step,
        entities: makeCells(n, clauses, assignment),
        edges: [],
        description: `MaxSAT over ${n} variable(s) and ${clauses.length} clause(s); best starts at -1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { best, clauses: clauses.length },
    };
    step += 1;

    function bound(): number {
        let count = 0;
        for (const clause of clauses) {
            if (clauseStatus(clause, assignment) !== "unsat") count += 1;
        }
        return count;
    }

    function satisfiedCount(): number {
        return clauses.filter((clause) => clauseStatus(clause, assignment) === "sat").length;
    }

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (index === n) {
            leaves += 1;
            const satisfied = satisfiedCount();
            const improved = satisfied > best;
            if (improved) {
                best = satisfied;
                bestAssignment = assignment.map((value) => (value === true ? 1 : 0));
            }
            const states = new Map<string, EntityState>();
            if (improved) {
                for (let v = 0; v < n; v += 1) states.set(`var-${v}`, "sorted");
            }
            yield {
                stepNumber: step,
                entities: makeCells(n, clauses, assignment, states),
                edges: [],
                description: improved
                    ? `Leaf ${leaves}: ${satisfied} clause(s) satisfied - new best ${best}.`
                    : `Leaf ${leaves}: ${satisfied} clause(s) satisfied - best stays ${best}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { best, satisfied, leaves },
            };
            step += 1;
            return;
        }

        const variableStates = new Map<string, EntityState>([[`var-${index}`, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(n, clauses, assignment, variableStates),
            edges: [],
            description: `Depth ${index}: next variable is x${index + 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { best, decisions },
        };
        step += 1;

        const optimistic = bound();
        yield {
            stepNumber: step,
            entities: makeCells(n, clauses, assignment),
            edges: [],
            description: `Upper bound ${optimistic} from clauses not yet falsified.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { best, bound: optimistic },
        };
        step += 1;

        if (optimistic <= best) {
            prunes += 1;
            yield {
                stepNumber: step,
                entities: makeCells(
                    n,
                    clauses,
                    assignment,
                    new Map<string, EntityState>([[`var-${index}`, "highlight"]]),
                ),
                edges: [],
                description: `Bound ${optimistic} <= best ${best} - prune this branch.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { best, bound: optimistic, prunes },
            };
            step += 1;
            return;
        }

        yield {
            stepNumber: step,
            entities: makeCells(n, clauses, assignment),
            edges: [],
            description: `Bound ${optimistic} > best ${best} - keep searching this branch.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { best, bound: optimistic, prunes },
        };
        step += 1;

        for (const value of [true, false]) {
            decisions += 1;
            assignment[index] = value;
            yield {
                stepNumber: step,
                entities: makeCells(
                    n,
                    clauses,
                    assignment,
                    new Map<string, EntityState>([[`var-${index}`, "active"]]),
                ),
                edges: [],
                description: `Branch: set x${index + 1} = ${value ? "true" : "false"}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { best, decisions },
            };
            step += 1;
            yield* search(index + 1);
            assignment[index] = null;
        }
    }

    yield* search(0);

    const finalAssignment = bestAssignment as number[] | null;
    yield {
        stepNumber: step,
        entities: makeCells(
            n,
            clauses,
            finalAssignment === null ? assignment : finalAssignment.map((value) => value === 1),
        ),
        edges: [],
        description: `Done: best is ${best} satisfied clause(s) after ${prunes} prune(s).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { best, assignment: bestAssignment, prunes, leaves },
    };
}

/** The MaxSAT module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maxsat",
    name: "MaxSAT (Branch and Bound)",
    category: "searching",
    complexity: { time: "O(2^n m)", space: "O(n + m)" },
    defaultInput: {
        numVariables: 4,
        clauses: [
            [1, 2],
            [-1, 3],
            [-2, -3],
            [1, -3],
            [2, 4],
            [-4, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: best <- -1, assignment <- empty",
        "pick the next unassigned variable x",
        "compute upper bound = clauses not yet falsified",
        "if bound <= best: prune this branch and backtrack",
        "if all variables assigned: count satisfied clauses and update best, otherwise branch on x = true then x = false",
        "done: return the best count and its assignment",
    ],
    education: {
        intuition:
            "When clauses conflict, satisfying all of them is impossible, so aim for the most. Assign variables one at a time and abandon a branch as soon as even the optimistic count cannot beat the best complete assignment seen so far.",
        invariants: [
            "The incumbent is the best fully assigned solution found so far.",
            "The bound of a node is at least the number of clauses any completion can satisfy.",
        ],
        correctness:
            "The bound counts every clause that is not already falsified, so it never underestimates a completion. Pruning a node whose bound cannot exceed the incumbent therefore loses no optimal solution. Every leaf is evaluated and the incumbent only grows, so the final value is the maximum.",
        complexityRationale:
            "There are 2^n assignments and each leaf counts m clauses, giving O(2^n m) worst-case time. The assignment uses O(n) and the clauses O(m) space; pruning usually examines far fewer leaves.",
        uses: [
            "Maximum satisfiability and soft-constraint reasoning",
            "Configuration and scheduling with preferences",
            "A baseline for comparing MaxSAT heuristics",
        ],
        references: [
            "Hansen and Jaumard, Algorithms for the maximum satisfiability problem, 1990",
            "Biere et al., Handbook of Satisfiability, IOS Press, 2009",
        ],
        workedExample:
            "For (x1) and (NOT x1), no assignment satisfies both. Setting x1 true satisfies one clause, and so does false; the maximum is 1.",
    },
};

export default module;
