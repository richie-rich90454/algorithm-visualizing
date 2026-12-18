/**
 * conflict-directed-backjumping.ts – Conflict-Directed Backjumping (CBJ)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Solves a small constraint problem (all-different on the constrained pairs
 * A≠B and A≠C) by depth-first assignment, but records *why* a branch failed.
 * Each variable accumulates a conflict set of earlier variables responsible
 * for its failures. When a variable exhausts its domain it does not blindly
 * return to the previous variable: it jumps to the deepest variable named in
 * its conflict set, skipping intermediate variables whose values provably
 * cannot change the outcome.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^n) worst – but usually far fewer nodes than chronological
 *          backtracking because irrelevant subtrees are skipped
 *   Space: O(n + |conflict sets|) for the assignment and conflict sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A fresh consistent assignment is YELLOW (comparing).
 *   - A rejected value flashes PINK (highlight).
 *   - A backjump or retry is RED (swapped).
 *   - The final solution turns GREEN (sorted); one cell per variable.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete: it never skips a variable that could still lead to a solution.
 *   - Conflict sets are the key idea: they turn "go back one level" into
 *     "go back to the culprit".
 *   - The same bookkeeping powers modern CDCL SAT solvers.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VARS = ["A", "B", "C"];
const CONSTRAINTS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
];

function constrained(u: string, v: string): boolean {
    return CONSTRAINTS.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
}

/** All constraints in this demo are binary not-equal relations. */
function violates(u: string, uv: number, v: string, vv: number): boolean {
    return constrained(u, v) && uv === vv;
}

function makeCells(
    assign: Map<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return VARS.map((v) => ({
        id: `cell-${v}`,
        type: "cell" as const,
        label: assign.has(v) ? `${v}=${assign.get(v)}` : `${v}=?`,
        value: assign.get(v) ?? 0,
        state: states.get(v) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { variable: v, value: assign.get(v) ?? -1 },
    }));
}

interface CBJResult {
    solved: boolean;
    conflicts: Set<string>;
    solution?: Map<string, number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { domains?: Record<string, number[]> } | null) ?? {};
    const domains: Record<string, number[]> = {};
    for (const v of VARS) {
        const d = task.domains?.[v];
        domains[v] = Array.isArray(d) && d.length > 0 ? [...(d as number[])] : [1, 2];
    }

    const assign = new Map<string, number>();
    let step = 0;
    let backjumps = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState> = new Map(),
        conflict: Set<string> = new Set(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(assign, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            backjumps,
            assignments: assign.size,
            conflict: [...conflict].join(","),
        },
    });

    yield frame(
        `CBJ over ${VARS.join(", ")} with constraints A≠B and A≠C; conflict sets start empty.`,
        0,
    );
    step += 1;

    function* cbj(level: number): Generator<VisualFrame, CBJResult, unknown> {
        if (level === VARS.length) {
            return { solved: true, conflicts: new Set(), solution: new Map(assign) };
        }
        const v = VARS[level] as string;
        const conf = new Set<string>();
        for (const val of domains[v] as number[]) {
            assign.set(v, val);
            const direct = new Set<string>();
            for (let j = 0; j < level; j += 1) {
                const u = VARS[j] as string;
                const uv = assign.get(u);
                if (uv !== undefined && violates(u, uv, v, val)) direct.add(u);
            }
            if (direct.size > 0) {
                for (const c of direct) conf.add(c);
                yield frame(
                    `${v}=${val} violates a constraint with {${[...direct].join(",")}} – reject it.`,
                    2,
                    new Map([[v, "highlight"]]),
                    conf,
                );
                step += 1;
                assign.delete(v);
                continue;
            }

            yield frame(
                `${v}=${val} is consistent – descend.`,
                1,
                new Map([[v, "comparing"]]),
                conf,
            );
            step += 1;

            const result = yield* cbj(level + 1);
            if (result.solved) return result;
            for (const c of result.conflicts) conf.add(c);

            if (!conf.has(v)) {
                assign.delete(v);
                backjumps += 1;
                yield frame(
                    `Conflict set {${[...conf].join(",")}} does not mention ${v} – backjump over it.`,
                    3,
                    new Map([[v, "swapped"]]),
                    conf,
                );
                step += 1;
                return { solved: false, conflicts: conf };
            }

            conf.delete(v);
            assign.delete(v);
            yield frame(
                `Conflict set names ${v} – retry ${v} with its next value.`,
                4,
                new Map([[v, "swapped"]]),
                conf,
            );
            step += 1;
        }

        yield frame(
            `${v} exhausted its domain; returning conflict set {${[...conf].join(",")}}.`,
            5,
            new Map([[v, "error"]]),
            conf,
        );
        step += 1;
        return { solved: false, conflicts: conf };
    }

    const result = yield* cbj(0);

    if (result.solved && result.solution) {
        const done = new Map<string, EntityState>(
            VARS.map((v) => [v, "sorted"] as [string, EntityState]),
        );
        assign.clear();
        for (const [k, v] of result.solution) assign.set(k, v);
        yield frame(
            `Solution ${VARS.map((v) => `${v}=${assign.get(v)}`).join(", ")} found after ${backjumps} backjump(s).`,
            6,
            done,
        );
    } else {
        yield frame(
            "No solution exists for these domains.",
            6,
            new Map(VARS.map((v) => [v, "error"])),
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When a variable runs out of values, ordinary backtracking returns to the previous variable even if that variable had nothing to do with the failure. CBJ instead tracks which earlier assignments caused each failure and jumps straight to the deepest culprit, leaving irrelevant variables untouched.",
        invariants: [
            "The conflict set of a variable only contains variables assigned earlier.",
            "Every assignment on the current path satisfies all constraints among assigned variables.",
            "A variable is only skipped when it is absent from the returned conflict set.",
        ],
        correctness:
            "If a subtree fails with conflict set S and the current variable v is not in S, then changing v cannot affect any of the constraints that caused the failure, so every remaining value of v fails identically and v can be skipped. If v is in S, its current value participates in the failure, so the search retries v with another value. Because no value that could lead to a solution is discarded, CBJ is complete; the returned assignment is checked for consistency before it is reported.",
        complexityRationale:
            "The worst case still explores all d^n combinations, but each conflict set prunes whole subtrees of variables that cannot influence a failure. Maintaining sets costs time proportional to their size, and the assignment plus conflict sets use O(n) space aside from the sets.",
        uses: [
            "Constraint satisfaction solvers for scheduling and configuration",
            "Graph coloring and puzzle solvers",
            "The conceptual basis for clause learning in SAT solvers",
        ],
        references: [
            "Prosser, Hybrid Algorithms for the Constraint Satisfaction Problem, Computational Intelligence, 1993",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 6",
        ],
        workedExample:
            "With A≠B, A≠C and all domains [1,2]: A=1 and B=1 succeed, but C fails against A for both values. C returns the conflict set {A}. B is not in it, so B is skipped entirely and the failure goes back to A. A is retried with 2, after which B=1 and C=1 form a valid solution.",
    },
    id: "conflict-directed-backjumping",
    name: "Conflict-Directed Backjumping",
    category: "searching",
    complexity: { time: "O(d^n) worst", space: "O(n)" },
    defaultInput: { domains: { A: [1, 2, 3], B: [1], C: [2] } },
    visualType: "grid",
    run,
    pseudocode: [
        "assign variables in a fixed order, each with an empty conflict set",
        "try the next domain value; if it is consistent, descend",
        "if a value violates a constraint: add the culprit to the conflict set",
        "when a variable exhausts its domain, return its conflict set",
        "if the conflict set omits the current variable, backjump over it",
        "if it names the current variable, retry that variable with a new value",
        "done: report a consistent solution or that none exists",
    ],
};

export default module;
