/**
 * generalized-arc-consistency.ts – GAC-2001
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Generalized arc consistency extends arc consistency from binary constraints
 * to constraints over any number of variables. A value is supported when some
 * allowed tuple of the constraint contains it while every other value in that
 * tuple is still in its domain. GAC-2001 removes unsupported values and keeps,
 * for every variable-value-constraint triple, the index of the last tuple that
 * worked as a support. Because domains only shrink, a stale support can never
 * become valid again, so the next search resumes at that index instead of
 * rescanning the whole constraint.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e·d·t) for e constraint checks, domain size d, tuple count t
 *   Space: O(n·d + supports) for the domains and support indices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows its remaining domain.
 *   - The variable being revised is YELLOW (comparing).
 *   - Other variables in the same constraint are PINK (highlight).
 *   - A domain that loses values flashes RED; the final domains turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: it only removes values that have no local support.
 *   - Incomplete: a nonempty result does not by itself prove satisfiability.
 *   - The support reuse is what separates GAC-2001 from a naive GAC loop.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface NaryConstraint {
    scope: string[];
    tuples: number[][];
}

export interface GacEvent {
    kind: "start" | "pop" | "constraint" | "support" | "remove" | "enqueue" | "done";
    line: number;
    description: string;
    variable: string;
    value?: number;
    constraint?: number;
    domains: Record<string, number[]>;
    removed: number;
}

export function gacSolve(
    variables: string[],
    initialDomains: Record<string, number[]>,
    constraints: NaryConstraint[],
): { consistent: boolean; domains: Record<string, number[]>; events: GacEvent[] } {
    const domains: Record<string, number[]> = {};
    for (const v of variables) domains[v] = [...(initialDomains[v] ?? [])];
    const events: GacEvent[] = [];
    let removed = 0;

    const snapshot = (): Record<string, number[]> => {
        const out: Record<string, number[]> = {};
        for (const v of variables) out[v] = [...(domains[v] ?? [])];
        return out;
    };
    const record = (
        kind: GacEvent["kind"],
        line: number,
        description: string,
        variable: string,
        extra: { value?: number; constraint?: number } = {},
    ): void => {
        events.push({ kind, line, description, variable, domains: snapshot(), removed, ...extra });
    };

    const queue: Array<[string, number]> = [];
    const queued = new Set<string>();
    const push = (v: string, value: number): void => {
        const key = `${v}|${value}`;
        if (queued.has(key)) return;
        queued.add(key);
        queue.push([v, value]);
    };
    for (const v of variables) for (const value of domains[v] ?? []) push(v, value);

    const supports = new Map<string, number>();
    record(
        "start",
        0,
        `Initialized ${variables.length} domains and queued every value.`,
        variables[0] ?? "",
    );

    while (queue.length > 0) {
        const [x, a] = queue.shift() as [string, number];
        queued.delete(`${x}|${a}`);
        if (!(domains[x] ?? []).includes(a)) continue;
        record("pop", 1, `Pop ${x}=${a} for revision.`, x, { value: a });

        for (let ci = 0; ci < constraints.length; ci += 1) {
            const constraint = constraints[ci] as NaryConstraint;
            const pos = constraint.scope.indexOf(x);
            if (pos < 0) continue;
            record(
                "constraint",
                2,
                `Revise ${x}=${a} against constraint ${ci} on [${constraint.scope.join(", ")}].`,
                x,
                {
                    value: a,
                    constraint: ci,
                },
            );

            const key = `${x}|${a}|${ci}`;
            let support = supports.get(key) ?? 0;
            record("support", 3, `Resume the support scan for ${x}=${a} at tuple ${support}.`, x, {
                value: a,
                constraint: ci,
            });
            let found = -1;
            for (let t = support; t < constraint.tuples.length; t += 1) {
                const tuple = constraint.tuples[t] as number[];
                if (tuple[pos] !== a) continue;
                let ok = true;
                for (let j = 0; j < constraint.scope.length; j += 1) {
                    if (j === pos) continue;
                    const y = constraint.scope[j] as string;
                    if (!(domains[y] ?? []).includes(tuple[j] as number)) {
                        ok = false;
                        break;
                    }
                }
                if (ok) {
                    found = t;
                    break;
                }
            }

            if (found >= 0) {
                supports.set(key, found);
                continue;
            }

            domains[x] = (domains[x] ?? []).filter((value) => value !== a);
            removed += 1;
            record("remove", 4, `No support for ${x}=${a}; remove it from the domain.`, x, {
                value: a,
                constraint: ci,
            });
            for (let cj = 0; cj < constraints.length; cj += 1) {
                const c = constraints[cj] as NaryConstraint;
                if (!c.scope.includes(x)) continue;
                for (const y of c.scope) {
                    for (const value of domains[y] ?? []) push(y, value);
                }
            }
            record(
                "enqueue",
                5,
                `Re-enqueued values that may have lost ${x}=${a} as a support.`,
                x,
                {
                    value: a,
                    constraint: ci,
                },
            );
            break;
        }
    }

    const consistent = variables.every((v) => (domains[v] ?? []).length > 0);
    record(
        "done",
        6,
        consistent
            ? "Domains are generalized arc consistent; every remaining value has local support."
            : "A domain became empty, so the constraints are inconsistent.",
        variables[0] ?? "",
    );
    return { consistent, domains, events };
}

function makeCells(
    variables: string[],
    domains: Record<string, number[]>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return variables.map((v) => {
        const domain = domains[v] ?? [];
        return {
            id: `cell-${v}`,
            type: "cell" as const,
            label: `${v}:{${domain.join(",")}}`,
            value: domain.length,
            state: states.get(v) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { variable: v, size: domain.length },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    void input;
    const variables = ["A", "B", "C", "D"];
    const domains: Record<string, number[]> = {
        A: [1, 2, 3],
        B: [1, 2, 3],
        C: [1, 2, 3],
        D: [1, 2, 3],
    };
    const permutations: number[][] = [];
    for (let x = 1; x <= 3; x += 1) {
        for (let y = 1; y <= 3; y += 1) {
            for (let z = 1; z <= 3; z += 1) {
                if (x !== y && x !== z && y !== z) permutations.push([x, y, z]);
            }
        }
    }
    const lessPairs: number[][] = [];
    for (let x = 1; x <= 3; x += 1) {
        for (let y = 1; y <= 3; y += 1) {
            if (x < y) lessPairs.push([x, y]);
        }
    }
    const constraints: NaryConstraint[] = [
        { scope: ["A", "B", "C"], tuples: permutations },
        { scope: ["A", "D"], tuples: lessPairs },
        { scope: ["B", "D"], tuples: lessPairs },
    ];
    const { events } = gacSolve(variables, domains, constraints);

    for (let step = 0; step < events.length; step += 1) {
        const event = events[step] as GacEvent;
        const states = new Map<string, EntityState>();
        if (event.kind === "pop" || event.kind === "support")
            states.set(event.variable, "comparing");
        if (event.kind === "constraint") {
            const c = constraints[event.constraint ?? 0];
            for (const v of c?.scope ?? [])
                states.set(v, v === event.variable ? "comparing" : "highlight");
        }
        if (event.kind === "remove") states.set(event.variable, "error");
        if (event.kind === "enqueue") states.set(event.variable, "highlight");
        if (event.kind === "done") {
            for (const v of variables) states.set(v, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeCells(variables, event.domains, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "grid",
            meta: {
                removed: event.removed,
                variable: event.variable,
                constraint: event.constraint ?? -1,
            },
        };
    }
}

const module: AlgorithmModule = {
    id: "generalized-arc-consistency",
    name: "Generalized Arc Consistency (GAC-2001)",
    category: "searching",
    complexity: { time: "O(e·d·t)", space: "O(n·d)" },
    defaultInput: { variables: ["A", "B", "C", "D"], domain: [1, 2, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the domains and enqueue every variable-value pair",
        "pop a pair (x,a) from the queue",
        "for each constraint c containing x: seek a support tuple with x=a",
        "resume from the last support index; domains only shrink",
        "if no support exists: remove a from D(x)",
        "enqueue every pair that may have lost a support",
        "done: domains are generalized arc consistent, or one is empty",
    ],
    education: {
        intuition:
            "Arc consistency asks whether each value of a variable can be paired with some value of every neighbor. With a constraint over three or more variables the same idea needs a whole tuple as the witness. GAC-2001 stores where the last witness was found and starts there next time, because deleted values never come back.",
        invariants: [
            "Every value still in a domain has a support tuple for each constraint that mentions it.",
            "Support indices only move forward, never backward.",
            "Removed values are never restored during this run.",
        ],
        correctness:
            "A value is removed only when a full scan of the constraint tuples finds no tuple containing it whose other entries are all in their domains. Such a value cannot appear in any solution, so removal is sound. When the queue empties, every remaining value has passed this test for every constraint, which is exactly generalized arc consistency.",
        complexityRationale:
            "Each support scan advances a per-triple index through the tuples at most once, so support searches are bounded by the total number of tuples over all constraint checks. Domains and support indices take O(n·d) space.",
        uses: [
            "Propagation in constraint solvers with n-ary constraints",
            "Sudoku and Latin-square style puzzles",
            "Preprocessing before backtracking or branch-and-bound",
        ],
        references: [
            "Bessière and Régin, Refining the Basic Constraint Propagation Algorithm, 2001",
            "Mackworth, Consistency in Networks of Relations, 1977",
            "Dechter, Constraint Processing, 2003",
        ],
        workedExample:
            "With A, B, C all-different over {1,2,3}, every value initially has support. Once A<D and B<D are also imposed, D cannot be 1, and any tuple that used D=1 loses its support. GAC-2001 removes 1 from D and re-enqueues the affected values.",
    },
};

export default module;
