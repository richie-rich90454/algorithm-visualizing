/**
 * ppsz-sat-search.ts – PPSZ SAT Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PPSZ is a randomized one-pass satisfiability search. Instead of branching
 * and backtracking, it draws a variable order biased toward variables in many
 * short clauses, assigns the variables in that order to random truth values,
 * and unit-propagates after every assignment. A falsified clause throws the
 * whole trial away. Repeating independent trials gives a surprisingly strong
 * solver: the biased order makes the first variables likely to decide the
 * hard clauses, and the absence of backtracking keeps each trial cheap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(trials · n · m) for n variables and m clauses
 *   Space: O(n + m) per trial
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The guessed variable is YELLOW (active).
 *   - Unit-propagated variables are PINK (comparing).
 *   - A falsified clause turns the variable RED (error); a model is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Incomplete: failure to find a model does not prove unsatisfiability.
 *   - Sound: any reported assignment satisfies every clause.
 *   - Trials are independent, so the success probability grows geometrically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PpszTask {
    clauses?: number[][];
    variables?: number;
    seed?: number;
    trials?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function normalizeClauses(raw: number[][], variableCount: number): number[][] {
    const result: number[][] = [];
    for (const clause of raw) {
        if (!Array.isArray(clause)) continue;
        const literals = [
            ...new Set(
                clause.filter(
                    (lit) => Number.isInteger(lit) && lit !== 0 && Math.abs(lit) <= variableCount,
                ),
            ),
        ];
        if (clause.length > 0 && literals.length === 0) continue;
        if (literals.some((lit) => literals.includes(-lit))) continue;
        result.push(literals);
    }
    return result;
}

function makeCells(
    variableCount: number,
    assign: Map<number, boolean>,
    states: Map<number, EntityState> = new Map(),
    source: Map<number, string> = new Map(),
): VisualEntity[] {
    return Array.from({ length: variableCount }, (_, variable) => ({
        id: `var-${variable}`,
        type: "cell" as const,
        label: assign.has(variable)
            ? `x${variable + 1}=${assign.get(variable) ? "T" : "F"}`
            : `x${variable + 1}=?`,
        value: assign.has(variable) ? 1 : 0,
        state: states.get(variable) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            variable,
            value: assign.get(variable) ?? false,
            source: source.get(variable) ?? "none",
        },
    }));
}

function clauseStatus(
    clause: number[],
    assign: Map<number, boolean>,
): "sat" | "unsat" | "unit" | "open" {
    let unassigned = 0;
    for (const lit of clause) {
        const value = assign.get(Math.abs(lit) - 1);
        if (value === undefined) unassigned += 1;
        else if (lit > 0 === value) return "sat";
    }
    if (unassigned === 0) return "unsat";
    if (unassigned === 1) return "unit";
    return "open";
}

function propagate(clauses: number[][], assign: Map<number, boolean>, forced: number[]): boolean {
    let changed = true;
    while (changed) {
        changed = false;
        for (const clause of clauses) {
            const status = clauseStatus(clause, assign);
            if (status === "unsat") return false;
            if (status !== "unit") continue;
            const lit = clause.find(
                (candidate) => assign.get(Math.abs(candidate) - 1) === undefined,
            ) as number;
            const variable = Math.abs(lit) - 1;
            const value = lit > 0;
            if (assign.has(variable)) {
                if (assign.get(variable) !== value) return false;
            } else {
                assign.set(variable, value);
                forced.push(variable);
                changed = true;
            }
        }
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PpszTask | null) ?? {};
    const rawClauses = Array.isArray(task.clauses)
        ? task.clauses
        : [
              [1, 2],
              [-1, 3],
              [-2, -3, 4],
              [2, -4],
              [-3, 4],
          ];
    const variableCount =
        typeof task.variables === "number"
            ? Math.max(1, Math.trunc(task.variables))
            : Math.max(1, ...rawClauses.flat().map((lit) => Math.abs(lit)));
    const clauses = normalizeClauses(rawClauses, variableCount);
    const seed = typeof task.seed === "number" ? Math.trunc(task.seed) : 2024;
    const trialLimit = typeof task.trials === "number" ? Math.max(1, Math.trunc(task.trials)) : 20;
    const rng = makeRng(seed);

    const weights = Array.from({ length: variableCount }, (_, variable) => {
        let weight = 0.25;
        for (const clause of clauses) {
            if (clause.some((lit) => Math.abs(lit) - 1 === variable)) {
                weight += 1 / 2 ** Math.max(0, clause.length - 1);
            }
        }
        return weight;
    });

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        assign: Map<number, boolean>,
        states: Map<number, EntityState> = new Map(),
        source: Map<number, string> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const satisfied = clauses.filter((clause) => clauseStatus(clause, assign) === "sat").length;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(variableCount, assign, states, source),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                variables: variableCount,
                clauses: clauses.length,
                satisfied,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("PPSZ starts from a CNF and will try random biased orders.", 0, new Map());

    for (let trial = 0; trial < trialLimit; trial += 1) {
        const pool = Array.from({ length: variableCount }, (_, variable) => variable);
        const order: number[] = [];
        while (pool.length > 0) {
            const total = pool.reduce((sum, variable) => sum + (weights[variable] as number), 0);
            let pick = rng() * total;
            let chosen = pool[pool.length - 1] as number;
            for (const variable of pool) {
                pick -= weights[variable] as number;
                if (pick <= 0) {
                    chosen = variable;
                    break;
                }
            }
            order.push(chosen);
            pool.splice(pool.indexOf(chosen), 1);
        }
        yield emit(
            `Trial ${trial + 1}: order ${order.map((v) => `x${v + 1}`).join(" → ")}.`,
            1,
            new Map(),
            new Map(),
            new Map(),
            {
                trial: trial + 1,
                order: order.join(","),
            },
        );

        const assign = new Map<number, boolean>();
        const source = new Map<number, string>();
        let conflict = false;

        for (const variable of order) {
            if (assign.has(variable)) continue;
            const guess = rng() < 0.5;
            assign.set(variable, guess);
            source.set(variable, "guess");
            yield emit(
                `Guess x${variable + 1}=${guess ? "T" : "F"}.`,
                2,
                assign,
                new Map([[variable, "active"]]),
                source,
                { trial: trial + 1 },
            );

            const forced: number[] = [];
            const ok = propagate(clauses, assign, forced);
            for (const forcedVariable of forced) source.set(forcedVariable, "unit");
            const forcedStates = new Map<number, EntityState>(
                forced.map((v) => [v, "comparing"] as [number, EntityState]),
            );
            forcedStates.set(variable, "comparing");
            yield emit(
                forced.length > 0
                    ? `Unit propagation assigns ${forced.map((v) => `x${v + 1}`).join(", ")}.`
                    : "Unit propagation forces nothing new.",
                3,
                assign,
                forcedStates,
                source,
                { trial: trial + 1, forced: forced.join(",") },
            );
            if (!ok) {
                conflict = true;
                yield emit(
                    "A clause is falsified; abandon this trial.",
                    4,
                    assign,
                    new Map([[variable, "error"]]),
                    source,
                    {
                        trial: trial + 1,
                        conflict: true,
                    },
                );
                break;
            }
        }

        if (!conflict && clauses.every((clause) => clauseStatus(clause, assign) === "sat")) {
            for (let variable = 0; variable < variableCount; variable += 1) {
                if (!assign.has(variable)) {
                    assign.set(variable, false);
                    source.set(variable, "fill");
                }
            }
            const model = [...assign.entries()]
                .sort(([a], [b]) => a - b)
                .map(([variable, value]) => `${variable + 1}=${value ? "T" : "F"}`)
                .join(",");
            yield emit(
                `Every clause is satisfied: model ${model}.`,
                5,
                assign,
                new Map(
                    Array.from(
                        { length: variableCount },
                        (_, v) => [v, "sorted"] as [number, EntityState],
                    ),
                ),
                source,
                { trial: trial + 1, model, found: true },
            );
            yield emit(
                `Done: PPSZ returned a satisfying assignment.`,
                7,
                assign,
                new Map(),
                source,
                {
                    found: true,
                    model,
                },
            );
            return;
        }

        yield emit(
            `Trial ${trial + 1} failed; draw another random order.`,
            6,
            assign,
            new Map(),
            source,
            {
                trial: trial + 1,
            },
        );
    }

    yield emit(
        `Done: no model after ${trialLimit} trials, so the result is undetermined.`,
        7,
        new Map(),
        new Map(),
        new Map(),
        {
            found: false,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Backtracking solvers spend most of their time repairing bad early choices. PPSZ instead makes one pass: pick an order that puts variables from short clauses early, assign each variable randomly, and let unit propagation force the rest. If the pass fails, throw it away and draw a fresh order. The bias toward constrained variables makes a pass more likely to succeed than a purely uniform order.",
        invariants: [
            "Every assignment fixed by unit propagation is logically implied by the guesses so far.",
            "A trial is abandoned only when some clause is falsified under the current assignment.",
            "A reported model satisfies every clause.",
        ],
        correctness:
            "Soundness is immediate: a model is reported only after every clause is checked as satisfied. Unit propagation is sound because a clause with one unassigned literal must have that literal true. PPSZ is not complete: it may miss a model, so a failed run means only undetermined. The probability of success per trial is bounded away from zero for satisfiable formulas, so independent trials eventually succeed with high probability.",
        complexityRationale:
            "Each trial assigns n variables once, and after each assignment scans m clauses, so a trial is O(n·m). Repeating T trials gives O(T·n·m). The assignment map and clause list use O(n + m) space; no search tree is stored because there is no backtracking.",
        uses: [
            "Randomized SAT solving and preprocessing",
            "Theoretical upper bounds for k-SAT",
            "A contrast to systematic DPLL and local-search WalkSAT",
        ],
        references: [
            "Paturi, Pudlak, Saks, and Zane, An Improved Exponential-Time Algorithm for k-SAT, Journal of the ACM, 2005",
            "Gomes, Williams, Selman, and Kautz, Model Counting and Satisfiability, Handbook of Satisfiability, 2009",
            "Biere, Heule, and van Maaren, Handbook of Satisfiability, IOS Press, 2009",
        ],
        workedExample:
            "For (x1 ∨ x2) ∧ (¬x1 ∨ x3) ∧ (¬x2 ∨ ¬x3 ∨ x4), the order x1, x3, x2, x4 guesses x1=F and x3=T first. Unit propagation is not triggered, but the guesses satisfy the first two clauses; the trial continues until x4 is set or a clause fails.",
    },
    id: "ppsz-sat-search",
    name: "PPSZ SAT Search",
    category: "searching",
    complexity: { time: "O(trials·n·m)", space: "O(n + m)" },
    defaultInput: {
        clauses: [
            [1, 2],
            [-1, 3],
            [-2, -3, 4],
            [2, -4],
            [-3, 4],
        ],
        variables: 4,
        seed: 2,
        trials: 20,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "simplify the CNF and compute a weight for every variable",
        "for each trial, draw a weighted random order of the variables",
        "assign each variable in that order to a random truth value",
        "after each assignment, unit-propagate forced literals",
        "if some clause becomes falsified, abandon the trial",
        "if every clause is satisfied, return the assignment",
        "otherwise start another trial",
        "done: report a model, or undetermined after the trial limit",
    ],
};

export default module;
