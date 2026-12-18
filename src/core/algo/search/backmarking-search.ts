/**
 * backmarking-search.ts – Backmarking Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Backmarking is chronological backtracking that remembers the result of old
 * consistency checks. For every variable-value pair it stores Mark: the
 * shallowest assigned variable that caused a conflict, or the level just above
 * the variable when the pair was consistent. For every variable it stores
 * BackTo: the shallowest level that has changed since the variable was last
 * tried. If Mark < BackTo the old conflict cannot have changed, so the value
 * is rejected without any constraint checks. If Mark ≥ BackTo, only variables
 * from BackTo onward need to be checked again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^n) worst case, fewer consistency checks than plain backtracking
 *   Space: O(n·d) for Mark plus O(n) for BackTo
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows its current value, or "?" when unassigned.
 *   - Checked values are YELLOW (comparing); skipped values PINK (highlight).
 *   - Conflicts flash RED; a complete solution turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete and sound: it never skips a value that could still succeed.
 *   - It prunes checks, not the search tree; the visited nodes are the same as
 *     chronological backtracking.
 *   - Mark and BackTo are the ancestors of modern conflict-driven learning.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface BinaryConstraint {
    a: string;
    b: string;
    allowed: Array<[number, number]>;
}

export interface BackmarkEvent {
    kind:
        | "start"
        | "condition"
        | "check"
        | "skip"
        | "conflict"
        | "assign"
        | "backtrack"
        | "solution"
        | "fail";
    line: number;
    description: string;
    assignment: Record<string, number>;
    mark?: number;
    backTo?: number;
    variable?: string;
    checks: number;
}

function allowed(c: BinaryConstraint, x: number, y: number): boolean {
    return c.allowed.some(([p, q]) => p === x && q === y);
}

function compatible(
    constraints: BinaryConstraint[],
    u: string,
    uv: number,
    v: string,
    vv: number,
): boolean {
    for (const c of constraints) {
        if (c.a === u && c.b === v) return allowed(c, uv, vv);
        if (c.a === v && c.b === u) return allowed(c, vv, uv);
    }
    return true;
}

export function backmarkingSolve(
    variables: string[],
    domains: Record<string, number[]>,
    constraints: BinaryConstraint[],
): { solution: Record<string, number> | null; checks: number; events: BackmarkEvent[] } {
    const events: BackmarkEvent[] = [];
    const assignment = new Map<string, number>();
    const mark = new Map<string, Map<number, number>>();
    const backTo = new Map<string, number>();
    const checked = new Set<string>();
    let checks = 0;

    for (const v of variables) {
        mark.set(v, new Map((domains[v] ?? []).map((value) => [value, 0])));
        backTo.set(v, 0);
    }

    const snapshot = (): Record<string, number> => Object.fromEntries(assignment);
    const record = (
        kind: BackmarkEvent["kind"],
        line: number,
        description: string,
        extra: { mark?: number; backTo?: number; variable?: string } = {},
    ): void => {
        events.push({
            kind,
            line,
            description,
            assignment: snapshot(),
            checks,
            ...extra,
        });
    };

    const checkValue = (
        v: string,
        value: number,
        level: number,
        from: number,
    ): { ok: boolean; mark: number } => {
        let result = Math.max(0, level - 1);
        for (let j = from; j < level; j += 1) {
            const u = variables[j] as string;
            const uv = assignment.get(u);
            if (uv === undefined) continue;
            checks += 1;
            if (!compatible(constraints, u, uv, v, value)) {
                result = j;
                return { ok: false, mark: result };
            }
        }
        return { ok: true, mark: result };
    };

    const search = (level: number): boolean => {
        if (level === variables.length) {
            record(
                "solution",
                6,
                `Solution: ${variables.map((v) => `${v}=${assignment.get(v)}`).join(", ")}.`,
            );
            return true;
        }
        const v = variables[level] as string;
        for (const value of domains[v] ?? []) {
            const key = `${v}|${value}`;
            const oldMark = mark.get(v)?.get(value) ?? 0;
            const bt = backTo.get(v) ?? 0;
            record(
                "condition",
                1,
                `Mark(${v},${value})=${oldMark} versus BackTo(${v})=${bt}: ${checked.has(key) && oldMark < bt ? "known conflict" : "must recheck"}.`,
                { mark: oldMark, backTo: bt, variable: v },
            );
            if (checked.has(key) && oldMark < bt) {
                record(
                    "skip",
                    1,
                    `Skip ${v}=${value}: Mark ${oldMark} < BackTo ${bt}, so the old conflict persists.`,
                    {
                        mark: oldMark,
                        backTo: bt,
                        variable: v,
                    },
                );
                continue;
            }

            record(
                "check",
                2,
                `Check ${v}=${value} against levels ${checked.has(key) ? bt : 0}..${level - 1}.`,
                {
                    mark: oldMark,
                    backTo: bt,
                    variable: v,
                },
            );
            const result = checkValue(v, value, level, checked.has(key) ? bt : 0);
            checked.add(key);
            mark.get(v)?.set(value, result.mark);

            if (!result.ok) {
                record(
                    "conflict",
                    3,
                    `${v}=${value} conflicts at level ${result.mark}; record Mark=${result.mark}.`,
                    {
                        mark: result.mark,
                        backTo: bt,
                        variable: v,
                    },
                );
                continue;
            }

            assignment.set(v, value);
            record("assign", 4, `Assign ${v}=${value}; descend.`, {
                mark: result.mark,
                backTo: bt,
                variable: v,
            });
            if (search(level + 1)) return true;
            assignment.delete(v);
        }

        const changed = Math.max(0, level - 1);
        for (let k = level; k < variables.length; k += 1) {
            const name = variables[k] as string;
            backTo.set(name, Math.min(backTo.get(name) ?? 0, changed));
        }
        record(
            "backtrack",
            5,
            `${v} exhausted its domain; BackTo for this and later variables is now ${changed}.`,
            {
                backTo: changed,
                variable: v,
            },
        );
        return false;
    };

    record("start", 0, `Backmarking over ${variables.join(", ")}; Mark and BackTo start at 0.`);
    const solved = search(0);
    if (!solved) record("fail", 6, "No consistent assignment exists.");
    return { solution: solved ? snapshot() : null, checks, events };
}

function queensProblem(size = 4): {
    variables: string[];
    domains: Record<string, number[]>;
    constraints: BinaryConstraint[];
} {
    const variables = Array.from({ length: size }, (_, i) => `Q${i + 1}`);
    const domains: Record<string, number[]> = {};
    for (const v of variables) domains[v] = Array.from({ length: size }, (_, i) => i + 1);
    const constraints: BinaryConstraint[] = [];
    for (let i = 0; i < size; i += 1) {
        for (let j = i + 1; j < size; j += 1) {
            const allowedPairs: Array<[number, number]> = [];
            for (let x = 1; x <= size; x += 1) {
                for (let y = 1; y <= size; y += 1) {
                    if (x !== y && Math.abs(x - y) !== j - i) allowedPairs.push([x, y]);
                }
            }
            constraints.push({
                a: variables[i] as string,
                b: variables[j] as string,
                allowed: allowedPairs,
            });
        }
    }
    return { variables, domains, constraints };
}

function makeCells(
    variables: string[],
    assignment: Record<string, number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return variables.map((v) => ({
        id: `cell-${v}`,
        type: "cell" as const,
        label: assignment[v] === undefined ? `${v}=?` : `${v}=${assignment[v]}`,
        value: assignment[v] ?? 0,
        state: states.get(v) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { variable: v, value: assignment[v] ?? -1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const problem = queensProblem(4);
    const { events } = backmarkingSolve(problem.variables, problem.domains, problem.constraints);

    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as BackmarkEvent;
        const states = new Map<string, EntityState>();
        if (event.variable) {
            if (event.kind === "check" || event.kind === "assign" || event.kind === "condition") {
                states.set(event.variable, "comparing");
            }
            if (event.kind === "skip") states.set(event.variable, "highlight");
            if (event.kind === "conflict") states.set(event.variable, "error");
            if (event.kind === "backtrack") states.set(event.variable, "swapped");
        }
        if (event.kind === "solution") {
            for (const v of problem.variables) states.set(v, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeCells(problem.variables, event.assignment, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                checks: event.checks,
                mark: event.mark ?? -1,
                backTo: event.backTo ?? -1,
                assigned: Object.keys(event.assignment).length,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "backmarking-search",
    name: "Backmarking Search",
    category: "searching",
    complexity: { time: "O(d^n) worst", space: "O(n·d)" },
    defaultInput: { problem: "4-queens" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty assignment, Mark ← 0 and BackTo ← 0",
        "if Mark(x,a) < BackTo(x): skip a without checking",
        "else test x=a against assigned variables from BackTo(x) onward",
        "record Mark(x,a) at the first conflict, or level-1 if consistent",
        "if consistent: assign x=a and descend",
        "on a dead end: set BackTo(x)=level-1 and lower it for later variables",
        "done: return the solution or report no solution",
    ],
    education: {
        intuition:
            "Backtracking repeats the same checks after returning to a subtree. Backmarking remembers, for each value, which earlier variable spoiled it, and for each variable, how far back the search has since changed. A remembered conflict that is still on the path lets the value be rejected for free.",
        invariants: [
            "For any value, Mark is at most the shallowest variable that conflicted with it, or level-1 if it was consistent.",
            "BackTo(x) is at most the shallowest level changed since x was last tried.",
            "If Mark < BackTo, every variable involved in the old check still has the same value.",
        ],
        correctness:
            "When Mark < BackTo, the conflicting assignment at level Mark has not changed, so the value will fail again and skipping is safe. Otherwise all variables from BackTo onward are tested, which covers every assignment that could have changed. Exhausting a variable's domain therefore proves that no extension exists, exactly as in chronological backtracking.",
        complexityRationale:
            "The search tree is identical to backtracking, at most d^n leaves, but each value check starts at BackTo instead of 0 and known failures are skipped. Mark needs n·d entries and BackTo n entries, so space is O(n·d).",
        uses: [
            "Constraint solvers with many repeated consistency checks",
            "Teaching the difference between pruning values and pruning nodes",
            "A precursor to conflict-directed backjumping and clause learning",
        ],
        references: [
            "Haralick and Elliott, Increasing Tree Search Efficiency for Constraint Satisfaction Problems, 1980",
            "Gaschnig, Performance Measurement and Analysis of Certain Search Algorithms, 1979",
            "Dechter, Constraint Processing, 2003",
        ],
        workedExample:
            "In 4-queens, after Q1 and Q2 are placed, all values of Q3 may fail. Backmarking records the level of the conflict for each value. After backtracking to Q2, only values whose Mark is at or beyond the changed level are checked again; the rest are skipped immediately.",
    },
};

export default module;
