/**
 * stalmarck-sat.ts – Stålmarck's Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stålmarck's method proves satisfiability with a proof-by-dilemma rule rather
 * than chronological backtracking. It first does unit propagation. If the
 * formula is not decided, it picks a variable x and propagates both assumptions
 * x=true and x=false. A branch that contradicts proves the opposite literal,
 * which is added to the parent and propagated. If both branches survive, every
 * fact true in both is a common consequence and is added to the parent. Only
 * when neither branch yields a new fact does the search descend into one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) worst case, often far less because of learned facts
 *   Space: O(n + m) per decision level for the assignment and clause scan
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows T, F, or ?.
 *   - The assumed variable is YELLOW (comparing).
 *   - A contradiction flashes RED; a learned literal is PINK (highlight).
 *   - A common fact is PURPLE (pivot); the final model turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Complete and sound.
 *   - The dilemma rule is stronger than plain DPLL branching because it mines
 *     the results of both branches, not just one.
 *   - Triplets and the full Stålmarck proof calculus are omitted here; this is
 *     the dilemma-and-propagation core.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Assign = Map<number, boolean>;

interface StalEvent {
    kind: "start" | "unit" | "sat" | "assume" | "branch" | "conflict" | "learn" | "common" | "done";
    line: number;
    description: string;
    assignment: Record<number, boolean>;
    depth: number;
}

function clone(assign: Assign): Assign {
    return new Map(assign);
}

function snapshot(assign: Assign, variables: number): Record<number, boolean> {
    const out: Record<number, boolean> = {};
    for (let v = 1; v <= variables; v += 1) {
        const value = assign.get(v);
        if (value !== undefined) out[v] = value;
    }
    return out;
}

function literalValue(lit: number, assign: Assign): boolean | undefined {
    const value = assign.get(Math.abs(lit));
    if (value === undefined) return undefined;
    return lit > 0 ? value : !value;
}

function clauseStatus(clause: number[], assign: Assign): "sat" | "open" | "unit" | "conflict" {
    let unassigned = 0;
    let last = 0;
    for (const lit of clause) {
        const value = literalValue(lit, assign);
        if (value === true) return "sat";
        if (value === undefined) {
            unassigned += 1;
            last = lit;
        }
    }
    if (unassigned === 0) return "conflict";
    if (unassigned === 1) {
        assign.set(Math.abs(last), last > 0);
        return "unit";
    }
    return "open";
}

export function stalmarckSolve(
    variables: number,
    clauses: number[][],
): { sat: boolean; assignment: Record<number, boolean>; events: StalEvent[]; dilemmas: number } {
    const events: StalEvent[] = [];
    let dilemmas = 0;
    const record = (
        kind: StalEvent["kind"],
        line: number,
        description: string,
        assign: Assign,
        depth: number,
    ): void => {
        events.push({
            kind,
            line,
            description,
            assignment: snapshot(assign, variables),
            depth,
        });
    };

    const propagate = (assign: Assign, depth: number): boolean => {
        let changed = true;
        while (changed) {
            changed = false;
            for (let ci = 0; ci < clauses.length; ci += 1) {
                const clause = clauses[ci] as number[];
                const status = clauseStatus(clause, assign);
                if (status === "conflict") {
                    record(
                        "conflict",
                        1,
                        `Clause ${ci} is falsified during propagation.`,
                        assign,
                        depth,
                    );
                    return false;
                }
                if (status === "unit") {
                    const forced = clause.find((lit) => literalValue(lit, assign) === true);
                    record(
                        "unit",
                        1,
                        `Clause ${ci} forces ${forced !== undefined ? forced : "a literal"}; propagate it.`,
                        assign,
                        depth,
                    );
                    changed = true;
                }
            }
        }
        return true;
    };

    const allSat = (assign: Assign): boolean =>
        clauses.every((clause) => clauseStatus(clause, assign) === "sat");

    const dilemma = (assign: Assign, depth: number): { sat: boolean; model?: Assign } => {
        if (!propagate(assign, depth)) return { sat: false };
        if (allSat(assign)) {
            record("sat", 2, "Every clause is satisfied.", assign, depth);
            return { sat: true, model: assign };
        }

        let x = 1;
        while (x <= variables && assign.has(x)) x += 1;
        if (x > variables) return { sat: false };
        dilemmas += 1;
        record(
            "assume",
            3,
            `Dilemma ${dilemmas}: assume x${x}=true, then x${x}=false.`,
            assign,
            depth,
        );

        const withTrue = clone(assign);
        withTrue.set(x, true);
        const trueOk = propagate(withTrue, depth + 1);
        record(
            "branch",
            4,
            `Branch x${x}=true ${trueOk ? "survives propagation" : "contradicts"}.`,
            withTrue,
            depth + 1,
        );

        const withFalse = clone(assign);
        withFalse.set(x, false);
        const falseOk = propagate(withFalse, depth + 1);
        record(
            "branch",
            4,
            `Branch x${x}=false ${falseOk ? "survives propagation" : "contradicts"}.`,
            withFalse,
            depth + 1,
        );

        if (!trueOk && !falseOk) return { sat: false };
        if (!trueOk) {
            assign.set(x, false);
            record("learn", 5, `x${x}=true contradicted, so learn x${x}=false.`, assign, depth);
            return dilemma(assign, depth);
        }
        if (!falseOk) {
            assign.set(x, true);
            record("learn", 5, `x${x}=false contradicted, so learn x${x}=true.`, assign, depth);
            return dilemma(assign, depth);
        }

        let commonCount = 0;
        for (let v = 1; v <= variables; v += 1) {
            const tv = withTrue.get(v);
            const fv = withFalse.get(v);
            if (tv !== undefined && tv === fv && assign.get(v) !== tv) {
                assign.set(v, tv);
                commonCount += 1;
            }
        }
        record(
            "common",
            6,
            commonCount > 0
                ? `Both branches agree on ${commonCount} fact(s); add them to the parent.`
                : "No new common fact; descend into one surviving branch.",
            assign,
            depth,
        );
        if (commonCount > 0) return dilemma(assign, depth);

        const first = dilemma(withTrue, depth + 1);
        if (first.sat) return first;
        return dilemma(withFalse, depth + 1);
    };

    const empty: Assign = new Map();
    record(
        "start",
        0,
        `Stålmarck on ${variables} variables and ${clauses.length} clauses.`,
        empty,
        0,
    );
    const result = dilemma(empty, 0);
    record(
        "done",
        7,
        result.sat ? "SAT: the assignment satisfies every clause." : "UNSAT.",
        result.model ?? empty,
        0,
    );
    const assignment: Record<number, boolean> = {};
    if (result.sat) {
        const model = result.model ?? empty;
        for (let v = 1; v <= variables; v += 1) assignment[v] = model.get(v) ?? false;
    }
    return {
        sat: result.sat,
        assignment,
        events,
        dilemmas,
    };
}

function makeCells(
    variables: number,
    assignment: Record<number, boolean>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: variables }, (_, index) => {
        const v = index + 1;
        const value = assignment[v];
        return {
            id: `cell-x${v}`,
            type: "cell" as const,
            label: value === undefined ? `x${v}=?` : `x${v}=${value ? "T" : "F"}`,
            value: value === undefined ? 0 : value ? 1 : -1,
            state: states.get(v) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { variable: v, value: value ?? false },
        };
    });
}

const DEFAULT_CLAUSES: number[][] = [
    [1, 2],
    [-1, -2],
    [3, 4],
    [-3, 4],
    [3, -4],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { variables?: number; clauses?: number[][] } | null) ?? {};
    const variables =
        Number.isInteger(task.variables) && (task.variables as number) > 0
            ? Math.min(10, task.variables as number)
            : 4;
    const clauses: number[][] =
        Array.isArray(task.clauses) && task.clauses.length > 0
            ? task.clauses
                  .map((clause) =>
                      Array.isArray(clause)
                          ? clause.filter((lit) => Number.isInteger(lit) && lit !== 0)
                          : [],
                  )
                  .filter((clause) => clause.length > 0)
            : DEFAULT_CLAUSES;
    const { events } = stalmarckSolve(variables, clauses);

    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as StalEvent;
        const states = new Map<number, EntityState>();
        if (event.kind === "assume") {
            let next = 1;
            while (next <= variables && event.assignment[next] !== undefined) next += 1;
            states.set(Math.min(variables, next), "comparing");
        }
        if (event.kind === "branch") {
            for (const key of Object.keys(event.assignment)) states.set(Number(key), "comparing");
        }
        if (event.kind === "conflict") {
            const assigned = Object.keys(event.assignment).map(Number);
            if (assigned.length > 0) states.set(Math.max(...assigned), "error");
        }
        if (event.kind === "learn") {
            for (const key of Object.keys(event.assignment)) states.set(Number(key), "highlight");
        }
        if (event.kind === "common") {
            for (const key of Object.keys(event.assignment)) states.set(Number(key), "pivot");
        }
        if (event.kind === "sat" || event.kind === "done") {
            for (let v = 1; v <= variables; v += 1) states.set(v, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeCells(variables, event.assignment, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                depth: event.depth,
                assigned: Object.keys(event.assignment).length,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "stalmarck-dilemma",
    name: "Stålmarck's Method",
    category: "searching",
    complexity: { time: "O(2^n) worst", space: "O(n+m)" },
    defaultInput: {
        variables: 4,
        clauses: [
            [1, 2],
            [-1, -2],
            [3, 4],
            [-3, 4],
            [3, -4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty assignment and the CNF clauses",
        "unit propagation: set forced literals and detect a falsified clause",
        "if every clause is satisfied: report SAT",
        "pick an unassigned variable x and assume x=true",
        "propagate the assumption; repeat the same for x=false",
        "if one branch contradicts: learn the opposite literal and propagate it",
        "if both branches agree on a literal: add that common fact",
        "done: report a satisfying assignment, or UNSAT",
    ],
    education: {
        intuition:
            "Instead of guessing x and abandoning the other guess, Stålmarck looks at both. If x=true explodes, x=false must hold. If neither explodes, whatever is true in both branches is true regardless of x, so it can be kept. Only when the two branches share no new fact does the method actually choose one and go deeper.",
        invariants: [
            "Every fact in the assignment is a logical consequence of the original clauses.",
            "Unit propagation never assigns a literal that is already false.",
            "A common fact is true under both surviving branches, hence under the parent.",
        ],
        correctness:
            "If a branch contradicts, its assumption is impossible, so the opposite literal follows. If both branches survive, any literal true in both follows by case analysis on x. Adding such facts preserves equisatisfiability. When no common fact is available, exploring one branch completely and then the other covers all models, so the final SAT or UNSAT answer is sound and complete.",
        complexityRationale:
            "Each dilemma can at most double the number of branches, so the worst case is exponential, O(2^n). Propagation scans the clauses repeatedly, and each level stores one assignment of n variables, so space is O(n+m) per level.",
        uses: [
            "Formal verification and hardware equivalence checking",
            "SAT instances where case analysis proves many shared facts",
            "Teaching proof-by-dilemma as a generalization of branching",
        ],
        references: [
            "Stålmarck and Säflund, Modeling and Verifying Systems and Software in Propositional Logic, 1990",
            "Sheeran and Stålmarck, A Tutorial on Stålmarck's Proof Procedure for Propositional Logic, 2000",
            "Biere et al., Handbook of Satisfiability, Chapter on conflict-driven solvers",
        ],
        workedExample:
            "Assume x1=true. Propagation may force x3=true and then x2=false. Assuming x1=false may force x2=true. If both branches survive and agree that x4=true, then x4=true is added without choosing x1 at all. A later assumption that contradicts a clause is learned as its negation.",
    },
};

export default module;
