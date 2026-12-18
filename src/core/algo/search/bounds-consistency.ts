/**
 * bounds-consistency.ts – Bounds Consistency by Interval Propagation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bounds consistency reasons about the *extremes* of integer domains instead of
 * every value. Each variable keeps an interval [lo, hi]. For a linear equation
 * Σ cᵢxᵢ = b, interval arithmetic gives the range of the left-hand side. If b
 * falls outside it the constraint is impossible. Otherwise each variable is
 * solved for in turn: xᵢ must lie in (b − range of the other terms) / cᵢ, and
 * its interval is intersected with that requirement. Any shrinkage re-queues
 * the constraints that mention the variable, until a fixpoint is reached.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(e · n · d) revisions to a fixpoint, d the domain diameter
 *   Space: O(n + e) for the intervals and the constraint queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per variable shows its current interval [lo, hi].
 *   - The variable being tightened is YELLOW (comparing).
 *   - Variables whose constraints were re-queued are PINK (highlight).
 *   - An emptied interval flashes RED (error).
 *   - The final fixpoint intervals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound: every integer solution stays inside the final intervals.
 *   - Incomplete: a non-empty result need not contain a solution.
 *   - Distinct from arc consistency because it prunes whole value ranges.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface BoundsConstraint {
    coefficients: number[];
    bound: number;
}

export interface BoundsProblem {
    variables: string[];
    domains: Array<[number, number]>;
    constraints: BoundsConstraint[];
}

type Interval = [number, number];

type BoundsEvent =
    | { kind: "start"; domains: Interval[] }
    | { kind: "check"; constraint: number; lhs: Interval; bound: number; domains: Interval[] }
    | {
          kind: "tighten";
          constraint: number;
          variable: number;
          from: Interval;
          to: Interval;
          domains: Interval[];
      }
    | { kind: "requeue"; variable: number; count: number; domains: Interval[] }
    | { kind: "inconsistent"; constraint: number; variable: number; domains: Interval[] }
    | { kind: "done"; domains: Interval[]; undecided: boolean };

export interface BoundsSolution {
    consistent: boolean;
    undecided: boolean;
    domains: Interval[];
    events: BoundsEvent[];
}

const defaultProblem: BoundsProblem = {
    variables: ["x", "y", "z"],
    domains: [
        [0, 10],
        [0, 10],
        [0, 10],
    ],
    constraints: [
        { coefficients: [1, 1, 0], bound: 4 },
        { coefficients: [0, 1, 1], bound: 6 },
        { coefficients: [1, 0, 1], bound: 4 },
    ],
};

const scale = ([lo, hi]: Interval, factor: number): Interval =>
    factor >= 0 ? [lo * factor, hi * factor] : [hi * factor, lo * factor];

const addInterval = ([a, b]: Interval, [c, d]: Interval): Interval => [a + c, b + d];

/**
 * Propagate interval bounds on a linear system.
 *
 * @param problem Variables, integer intervals, and linear equality constraints.
 * @returns Whether the bounds stayed consistent, the final intervals, and the trace.
 */
export function propagateBounds(problem: BoundsProblem): BoundsSolution {
    const n = problem.variables.length;
    const domains: Interval[] = problem.domains.map(([lo, hi]) => [lo, hi] as Interval);
    const events: BoundsEvent[] = [
        { kind: "start", domains: domains.map((d) => [...d] as Interval) },
    ];

    const queue = problem.constraints.map((_, index) => index);
    const inQueue = new Set<number>(queue);
    const constraintsOf: number[][] = Array.from({ length: n }, () => []);
    problem.constraints.forEach((constraint, constraintIndex) => {
        constraint.coefficients.forEach((value, variableIndex) => {
            if (value !== 0 && variableIndex < n)
                (constraintsOf[variableIndex] as number[]).push(constraintIndex);
        });
    });

    const snapshot = (): Interval[] => domains.map(([lo, hi]) => [lo, hi] as Interval);

    let guard = 0;
    const maxRevisions = 200;
    while (queue.length > 0 && guard < maxRevisions) {
        guard += 1;
        const ci = queue.shift() as number;
        inQueue.delete(ci);
        const constraint = problem.constraints[ci] as BoundsConstraint;

        let lhs: Interval = [0, 0];
        for (let index = 0; index < n; index += 1) {
            const coefficient = constraint.coefficients[index] ?? 0;
            const domain = domains[index] as Interval;
            lhs = addInterval(lhs, scale(domain, coefficient));
        }
        events.push({
            kind: "check",
            constraint: ci,
            lhs,
            bound: constraint.bound,
            domains: snapshot(),
        });

        if (constraint.bound < lhs[0] || constraint.bound > lhs[1]) {
            events.push({
                kind: "inconsistent",
                constraint: ci,
                variable: -1,
                domains: snapshot(),
            });
            return { consistent: false, undecided: false, domains, events };
        }

        let changed = false;
        for (let index = 0; index < n; index += 1) {
            const coefficient = constraint.coefficients[index] ?? 0;
            if (coefficient === 0) continue;
            const [lo, hi] = domains[index] as Interval;
            let others: Interval = [0, 0];
            for (let other = 0; other < n; other += 1) {
                if (other === index) continue;
                others = addInterval(
                    others,
                    scale(domains[other] as Interval, constraint.coefficients[other] ?? 0),
                );
            }
            const required = scale(
                [constraint.bound - others[1], constraint.bound - others[0]],
                1 / coefficient,
            );
            const newLo = Math.max(lo, Math.ceil(required[0] - 1e-9));
            const newHi = Math.min(hi, Math.floor(required[1] + 1e-9));
            if (newLo > newHi) {
                domains[index] = [newLo, newHi];
                events.push({
                    kind: "inconsistent",
                    constraint: ci,
                    variable: index,
                    domains: snapshot(),
                });
                return { consistent: false, undecided: false, domains, events };
            }
            if (newLo !== lo || newHi !== hi) {
                domains[index] = [newLo, newHi];
                changed = true;
                events.push({
                    kind: "tighten",
                    constraint: ci,
                    variable: index,
                    from: [lo, hi],
                    to: [newLo, newHi],
                    domains: snapshot(),
                });
                for (const neighbor of constraintsOf[index] ?? []) {
                    if (inQueue.has(neighbor)) continue;
                    inQueue.add(neighbor);
                    queue.push(neighbor);
                }
                events.push({
                    kind: "requeue",
                    variable: index,
                    count: queue.length,
                    domains: snapshot(),
                });
            }
        }

        if (changed && !inQueue.has(ci)) {
            inQueue.add(ci);
            queue.push(ci);
        }
    }

    // The revision cap can stop propagation before a fixpoint; say so instead
    // of presenting the partial intervals as final.
    const undecided = queue.length > 0;
    events.push({ kind: "done", domains: snapshot(), undecided });
    return { consistent: true, undecided, domains, events };
}

function makeCells(
    domains: Interval[],
    names: string[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return domains.map(([lo, hi], index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${names[index] ?? `v${index}`}∈[${lo},${hi}]`,
        value: hi - lo,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { variable: names[index] ?? `v${index}`, lo, hi },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as BoundsProblem).constraints)
            ? (input as BoundsProblem)
            : defaultProblem;
    const solution = propagateBounds(problem);
    let step = 0;

    const emit = (
        domains: Interval[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(domains, problem.variables, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { consistent: solution.consistent, ...extra },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                event.domains,
                new Map(),
                "Start with integer intervals for every variable.",
                0,
                {
                    constraints: problem.constraints.length,
                },
            );
        } else if (event.kind === "check") {
            yield emit(
                event.domains,
                new Map(),
                `Constraint ${event.constraint}: left side ranges over [${event.lhs[0]}, ${event.lhs[1]}], target ${event.bound}.`,
                1,
                { constraint: event.constraint, lhsLo: event.lhs[0], lhsHi: event.lhs[1] },
            );
            yield emit(
                event.domains,
                new Map(),
                event.bound >= event.lhs[0] && event.bound <= event.lhs[1]
                    ? `Target ${event.bound} lies inside the range, so the constraint is still possible.`
                    : `Target ${event.bound} lies outside the range: the system is inconsistent.`,
                2,
                {
                    constraint: event.constraint,
                    possible: event.bound >= event.lhs[0] && event.bound <= event.lhs[1],
                },
            );
        } else if (event.kind === "tighten") {
            yield emit(
                event.domains,
                new Map([[event.variable, "comparing"]]),
                `Constraint ${event.constraint} narrows x${event.variable} from [${event.from[0]}, ${event.from[1]}] to [${event.to[0]}, ${event.to[1]}].`,
                3,
                { constraint: event.constraint, variable: event.variable },
            );
        } else if (event.kind === "requeue") {
            yield emit(
                event.domains,
                new Map([[event.variable, "highlight"]]),
                `x${event.variable} changed: ${event.count} constraint(s) now queued.`,
                4,
                { variable: event.variable, queued: event.count },
            );
        } else if (event.kind === "inconsistent") {
            const states = new Map<number, EntityState>();
            if (event.variable >= 0) states.set(event.variable, "error");
            yield emit(
                event.domains,
                states,
                event.variable >= 0
                    ? `x${event.variable} has an empty interval under constraint ${event.constraint}: no solution.`
                    : `Constraint ${event.constraint} cannot meet its target: no solution.`,
                2,
                { consistent: false, constraint: event.constraint },
            );
        } else {
            const states = new Map<number, EntityState>(
                event.domains.map((_, index) => [index, "sorted"]),
            );
            const intervals = event.domains
                .map(([lo, hi], index) => `${problem.variables[index]}∈[${lo},${hi}]`)
                .join(", ");
            yield emit(
                event.domains,
                states,
                event.undecided
                    ? `Revision cap reached before a fixpoint – undecided: ${intervals}.`
                    : `Fixpoint reached: ${intervals}.`,
                5,
                { consistent: true, undecided: event.undecided },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "bounds-consistency",
    name: "Bounds Consistency",
    category: "searching",
    complexity: { time: "O(e·n·d)", space: "O(n + e)" },
    defaultInput: defaultProblem,
    visualType: "grid",
    run,
    pseudocode: [
        "start with integer intervals [lo, hi] for every variable",
        "pick a constraint and compute the interval of its left-hand side",
        "if the target bound lies outside that interval: report inconsistency",
        "for each variable, solve the equality for it and intersect the interval",
        "if any interval shrank: re-queue the constraints that mention the variable",
        "done: return the tightened intervals once no constraint changes",
    ],
    education: {
        intuition:
            "Many constraints only need to know how small and how large an expression can get. Interval arithmetic answers that cheaply, and inverting an equation turns a target value into a allowed range for each variable. Iterating these range cuts prunes large chunks of a domain without enumerating values.",
        invariants: [
            "Every interval only shrinks and always contains its original set of feasible values.",
            "Every value removed by a revision has no support for the target bound.",
            "At a fixpoint, each variable's interval is consistent with every constraint's extremes.",
        ],
        correctness:
            "For a linear equality, if a value of xᵢ participates in a solution then the other terms lie in their interval range, so xᵢ must lie in (b − others)/cᵢ. Intersecting with that requirement therefore never removes a solution. If the target is outside the left-side range, no assignment can satisfy the equality. Hence an inconsistency report is sound and the final intervals contain every solution.",
        complexityRationale:
            "Each revision costs O(n) interval operations and can shrink a domain by at least one integer unit, so there are O(n · d) effective shrinkages per constraint in the worst case, giving O(e · n · d) time. Storing n intervals and a queue of at most e constraints costs O(n + e).",
        uses: [
            "Constraint programming over integer and real variables",
            "Preprocessing before branch and bound on linear models",
            "Scheduling and resource allocation with interval domains",
        ],
        references: [
            "Benhamou, Puget and others, Revising Hull and Box Consistency, ICLP, 1999",
            "Apt, Principles of Constraint Programming, Cambridge University Press, 2003",
        ],
        workedExample:
            "With x, y, z ∈ [0, 10] and x + y = 4, y + z = 6, x + z = 4, the first constraint caps x and y at 4, the second forces z ≥ 2, and the third then caps x at 2. Feeding those back gives y ∈ [2, 4] and z ∈ [2, 4], and the only integer solution is x = 1, y = 3, z = 3.",
    },
};

export default module;
