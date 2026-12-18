/**
 * fourier-motzkin-elimination.ts – Fourier-Motzkin Elimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fourier-Motzkin decides the feasibility of a system of linear inequalities by
 * projecting out one variable at a time. For a chosen variable x, every
 * inequality is classified by the sign of x's coefficient. A positive one
 * (a·x + P ≤ b) and a negative one (c·x + Q ≤ d) are combined with positive
 * multipliers −c and a, which cancels x and yields a new inequality in the
 * remaining variables. Zero-coefficient inequalities are kept untouched. The
 * positive-only (or negative-only) inequalities are dropped because x can be
 * pushed far enough in one direction to satisfy them. A constant inequality
 * 0 ≤ negative bound proves infeasibility.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m²) new inequalities per variable, exponential across variables
 *   Space: O(m) per projected system, O(m · n) for the staged systems
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each inequality is a cell labeled with its coefficients and bound.
 *   - Positive/negative/zero groups are YELLOW, PINK, and VISITED at the split.
 *   - A newly combined inequality is GREEN (path) as it is appended.
 *   - A contradictory constant inequality flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for real feasibility; integer feasibility can be stricter.
 *   - Projection preserves feasibility: the new system is feasible iff the old
 *     one was, for the eliminated variable.
 *   - Inequality count can grow quadratically per eliminated variable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface LinearInequality {
    coefficients: number[];
    bound: number;
}

export interface FourierMotzkinProblem {
    variables: string[];
    inequalities: LinearInequality[];
}

type FmEvent =
    | { kind: "start"; system: LinearInequality[] }
    | { kind: "eliminate"; variable: number; system: LinearInequality[] }
    | {
          kind: "split";
          positive: number[];
          negative: number[];
          zero: number[];
          system: LinearInequality[];
      }
    | { kind: "keep"; count: number; system: LinearInequality[] }
    | {
          kind: "combine";
          left: number;
          right: number;
          result: LinearInequality;
          system: LinearInequality[];
      }
    | {
          kind: "scan";
          contradiction: LinearInequality | null;
          contradictionIndex: number;
          system: LinearInequality[];
      }
    | { kind: "repeat"; remaining: number; system: LinearInequality[] }
    | { kind: "done"; feasible: boolean; undecided: boolean; system: LinearInequality[] };

export interface FourierMotzkinSolution {
    feasible: boolean;
    undecided: boolean;
    stages: LinearInequality[][];
    events: FmEvent[];
}

const defaultProblem: FourierMotzkinProblem = {
    variables: ["x", "y"],
    inequalities: [
        { coefficients: [1, 1], bound: 4 },
        { coefficients: [2, -1], bound: 2 },
        { coefficients: [-1, 2], bound: 5 },
        { coefficients: [1, 0], bound: 5 },
    ],
};

const gcd = (a: number, b: number): number => {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
};

function normalize(inequality: LinearInequality): LinearInequality {
    let divisor = Math.abs(inequality.bound);
    for (const coefficient of inequality.coefficients) divisor = gcd(divisor, coefficient);
    if (divisor <= 1)
        return { coefficients: [...inequality.coefficients], bound: inequality.bound };
    return {
        coefficients: inequality.coefficients.map((coefficient) => coefficient / divisor),
        bound: inequality.bound / divisor,
    };
}

const isContradiction = (inequality: LinearInequality): boolean =>
    inequality.coefficients.every((coefficient) => coefficient === 0) && inequality.bound < 0;

const cloneSystem = (system: LinearInequality[]): LinearInequality[] =>
    system.map((inequality) => ({
        coefficients: [...inequality.coefficients],
        bound: inequality.bound,
    }));

/**
 * Eliminate every variable from a linear inequality system.
 *
 * @param problem Named variables and non-strict linear inequalities.
 * @returns Whether the system is feasible, the system after each elimination, and the trace.
 */
export function eliminateFourierMotzkin(problem: FourierMotzkinProblem): FourierMotzkinSolution {
    const n = problem.variables.length;
    let system = cloneSystem(problem.inequalities);
    const stages: LinearInequality[][] = [cloneSystem(system)];
    const events: FmEvent[] = [{ kind: "start", system: cloneSystem(system) }];
    let capped = false;

    for (let variable = n - 1; variable >= 0; variable -= 1) {
        events.push({ kind: "eliminate", variable, system: cloneSystem(system) });
        const positive: number[] = [];
        const negative: number[] = [];
        const zero: number[] = [];
        system.forEach((inequality, index) => {
            const coefficient = inequality.coefficients[variable] ?? 0;
            if (coefficient > 0) positive.push(index);
            else if (coefficient < 0) negative.push(index);
            else zero.push(index);
        });
        events.push({
            kind: "split",
            positive,
            negative,
            zero,
            system: cloneSystem(system),
        });

        const projected: LinearInequality[] = zero.map((index) => ({
            ...(system[index] as LinearInequality),
        }));
        events.push({ kind: "keep", count: projected.length, system: cloneSystem(projected) });

        for (const left of positive) {
            for (const right of negative) {
                if (projected.length > 2000) {
                    // shortcut: caps the projection to bound work; omitted
                    // pairs can only make the result weaker, so feasibility
                    // becomes undecided, never a false infeasibility.
                    capped = true;
                    break;
                }
                const p = system[left] as LinearInequality;
                const q = system[right] as LinearInequality;
                const pCoefficient = p.coefficients[variable] as number;
                const qCoefficient = q.coefficients[variable] as number;
                const pMultiplier = -qCoefficient;
                const qMultiplier = pCoefficient;
                const combined = normalize({
                    coefficients: p.coefficients.map(
                        (coefficient, index) =>
                            coefficient * pMultiplier + (q.coefficients[index] ?? 0) * qMultiplier,
                    ),
                    bound: p.bound * pMultiplier + q.bound * qMultiplier,
                });
                projected.push(combined);
                events.push({
                    kind: "combine",
                    left,
                    right,
                    result: combined,
                    system: cloneSystem(projected),
                });
            }
        }

        const contradictionIndex = projected.findIndex(isContradiction);
        const contradiction =
            contradictionIndex >= 0 ? (projected[contradictionIndex] as LinearInequality) : null;
        events.push({
            kind: "scan",
            contradiction,
            contradictionIndex,
            system: cloneSystem(projected),
        });
        if (contradiction) {
            events.push({ kind: "done", feasible: false, undecided: false, system: cloneSystem(projected) });
            return { feasible: false, undecided: false, stages, events };
        }

        const deduped: LinearInequality[] = [];
        const seen = new Set<string>();
        for (const inequality of projected) {
            const key = `${inequality.coefficients.join(",")}≤${inequality.bound}`;
            if (seen.has(key)) continue;
            seen.add(key);
            deduped.push(inequality);
        }
        system = deduped;
        stages.push(cloneSystem(system));
        events.push({ kind: "repeat", remaining: variable, system: cloneSystem(system) });
    }

    const feasible = !system.some(isContradiction);
    const undecided = capped && feasible;
    events.push({ kind: "done", feasible, undecided, system: cloneSystem(system) });
    return { feasible, undecided, stages, events };
}

function label(inequality: LinearInequality, variables: string[]): string {
    const terms: string[] = [];
    inequality.coefficients.forEach((coefficient, index) => {
        if (coefficient === 0) return;
        const name = variables[index] ?? `x${index}`;
        terms.push(`${coefficient > 0 && terms.length > 0 ? "+" : ""}${coefficient}${name}`);
    });
    if (terms.length === 0) terms.push("0");
    return `${terms.join("")}≤${inequality.bound}`;
}

function makeCells(
    system: LinearInequality[],
    variables: string[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    if (system.length === 0) {
        return [
            {
                id: "cell-empty",
                type: "cell",
                label: "(empty system)",
                value: 0,
                state: states.get(0) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return system.map((inequality, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: label(inequality, variables),
        value: inequality.bound,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input &&
        typeof input === "object" &&
        Array.isArray((input as FourierMotzkinProblem).inequalities)
            ? (input as FourierMotzkinProblem)
            : defaultProblem;
    const variables = problem.variables;
    const solution = eliminateFourierMotzkin(problem);
    let step = 0;

    const emit = (
        system: LinearInequality[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(system, variables, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { feasible: solution.feasible, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                event.system,
                new Map(),
                `Start with ${event.system.length} linear inequalities.`,
                0,
                {
                    count: event.system.length,
                },
            );
        } else if (event.kind === "eliminate") {
            yield emit(
                event.system,
                new Map(),
                `Eliminate ${variables[event.variable] ?? `x${event.variable}`}.`,
                1,
                { variable: event.variable },
            );
        } else if (event.kind === "split") {
            const states = new Map<number, EntityState>();
            for (const index of event.positive) states.set(index, "comparing");
            for (const index of event.negative) states.set(index, "highlight");
            for (const index of event.zero) states.set(index, "visited");
            yield emit(
                event.system,
                states,
                `Split: ${event.positive.length} positive, ${event.negative.length} negative, ${event.zero.length} zero coefficient(s).`,
                2,
                {
                    positive: event.positive.length,
                    negative: event.negative.length,
                    zero: event.zero.length,
                },
            );
        } else if (event.kind === "keep") {
            yield emit(
                event.system,
                new Map(event.system.map((_, index) => [index, "visited"])),
                `Keep ${event.count} zero-coefficient inequality(ies) unchanged.`,
                3,
                { kept: event.count },
            );
        } else if (event.kind === "combine") {
            const states = new Map<number, EntityState>();
            for (let index = 0; index + 1 < event.system.length; index += 1)
                states.set(index, "idle");
            states.set(event.system.length - 1, "path");
            yield emit(
                event.system,
                states,
                `Combine #${event.left} and #${event.right} → ${label(event.result, variables)}.`,
                4,
                { left: event.left, right: event.right },
            );
        } else if (event.kind === "scan") {
            const states = new Map<number, EntityState>();
            if (event.contradiction) states.set(event.contradictionIndex, "error");
            yield emit(
                event.system,
                states,
                event.contradiction
                    ? `Contradiction ${label(event.contradiction, variables)}: the system is infeasible.`
                    : "No constant inequality contradicts, so continue with the projected system.",
                5,
                { contradiction: event.contradiction !== null },
            );
        } else if (event.kind === "repeat") {
            yield emit(
                event.system,
                new Map(),
                `Projected system has ${event.system.length} inequality(ies); ${event.remaining} variable(s) left.`,
                6,
                { remaining: event.remaining, count: event.system.length },
            );
        } else {
            yield emit(
                event.system,
                new Map(
                    event.system.map((_, index) => [index, event.feasible ? "sorted" : "error"]),
                ),
                event.undecided
                    ? "The projection hit its size cap before every pair was combined: feasibility is undecided."
                    : event.feasible
                      ? "All variables eliminated with no contradiction: the system is feasible."
                      : "A contradictory constant inequality remains: the system is infeasible.",
                7,
                { feasible: event.feasible, undecided: event.undecided },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "fourier-motzkin-elimination",
    name: "Fourier-Motzkin Elimination",
    category: "searching",
    complexity: { time: "O(m²) per variable", space: "O(m·n)" },
    defaultInput: defaultProblem,
    visualType: "grid",
    run,
    pseudocode: [
        "start with the system of linear inequalities",
        "pick the next variable to eliminate",
        "split inequalities by the sign of that variable's coefficient",
        "keep the zero-coefficient inequalities unchanged",
        "combine each positive/negative pair to cancel the variable",
        "if some inequality reads 0 ≤ negative: report infeasible",
        "repeat on the projected system for the remaining variables",
        "done: when no variable remains, report feasible",
    ],
    education: {
        intuition:
            "A variable can be eliminated from a conjunction of linear inequalities by asking when the two sides can meet. Each inequality with a positive coefficient gives an upper limit on x, each with a negative coefficient gives a lower limit, and pairing them cancels x into a condition on the other variables. What remains is exactly the projection of the feasible region.",
        invariants: [
            "The projected system is feasible if and only if the previous one was.",
            "Zero-coefficient inequalities are carried through untouched.",
            "A constant inequality 0 ≤ b with b < 0 certifies infeasibility.",
        ],
        correctness:
            "For a fixed assignment of the other variables, the positive inequalities bound x from above and the negative ones from below, so some x exists exactly when every upper bound is at least every lower bound. Each combined inequality states one such comparison, so the projection is exact. Repeating over all variables leaves only constant inequalities, whose feasibility is immediate.",
        complexityRationale:
            "With p positive and q negative inequalities, the combination step creates p·q new ones, at most quadratic in the current count, and the count can compound across variables, giving exponential worst-case growth. Each projected system is linear in its own size, so storage is O(m · n) across stages.",
        uses: [
            "Feasibility and projection in linear programming",
            "Quantifier elimination for linear real arithmetic",
            "Dependence testing in compiler loop transformations",
        ],
        references: [
            "Fourier, reported in Dantzig and Eaves, Fourier-Motzkin Elimination and Its Dual, 1973",
            "Schrijver, Theory of Linear and Integer Programming, Wiley, 1986",
        ],
        workedExample:
            "For x + y ≤ 4, 2x − y ≤ 2, −x + 2y ≤ 5, x ≤ 5, eliminating y pairs the first with the second (3x ≤ 6) and the third with the second (3x ≤ 9), while x ≤ 5 is kept. Eliminating x leaves no negative coefficient, so the system is feasible, witnessed by (1, 1).",
    },
};

export default module;
