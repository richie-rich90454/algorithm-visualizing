/**
 * lagrangian-relaxation.ts – Lagrangian Relaxation for 0/1 Knapsack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lagrangian relaxation turns a hard constrained problem into an easy one by
 * moving a constraint into the objective with a price λ. For 0/1 knapsack with
 * capacity C, the relaxed objective is
 *
 *     L(λ) = max over x of Σ (valueᵢ − λ·weightᵢ)·xᵢ + λ·C,   λ ≥ 0.
 *
 * For a fixed λ the maximizer is trivial: take item i exactly when its reduced
 * value valueᵢ − λ·weightᵢ is positive. Every L(λ) is an upper bound on the true
 * optimum, so the smallest bound seen is the best one. The multiplier is tuned
 * by subgradient descent: g = Σ weightᵢ·xᵢ − C is the capacity violation, and
 * λ moves against it with a Polyak-style step. A feasible incumbent is kept
 * from any relaxed selection that fits, seeded by a greedy pass.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n) – one scan per multiplier update
 *   Space: O(n) for the items and the incumbent
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per item, labeled value/weight.
 *   - Items chosen by the relaxed solution are PINK (path).
 *   - A feasible selection that improves the incumbent turns GREEN (sorted).
 *   - The incumbent's items are highlighted at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every L(λ) is a valid upper bound for λ ≥ 0.
 *   - The incumbent is always feasible, so it is a valid lower bound.
 *   - The dual gap can stay positive because of the integrality of x.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface KnapsackItem {
    weight: number;
    value: number;
}

export interface LagrangianProblem {
    items: KnapsackItem[];
    capacity: number;
    iterations?: number;
}

type LagEvent =
    | { kind: "start"; lambda: number; incumbent: number }
    | { kind: "relax"; lambda: number }
    | { kind: "select"; selected: number[]; weight: number; value: number; lambda: number }
    | { kind: "bound"; bound: number; upper: number; lambda: number }
    | { kind: "feasible"; feasible: boolean; value: number; weight: number; incumbent: number }
    | { kind: "subgradient"; subgradient: number; step: number; lambda: number }
    | { kind: "update"; lambda: number }
    | { kind: "done"; upper: number; incumbent: number; bestItems: number[] };

export interface LagrangianSolution {
    upperBound: number;
    bestFeasible: number;
    bestItems: number[];
    lambda: number;
    events: LagEvent[];
}

const defaultProblem: LagrangianProblem = {
    items: [
        { weight: 2, value: 3 },
        { weight: 3, value: 4 },
        { weight: 4, value: 5 },
        { weight: 5, value: 6 },
    ],
    capacity: 5,
    iterations: 60,
};

/** Greedy value/weight incumbent, used to seed the lower bound. */
function greedyIncumbent(
    items: KnapsackItem[],
    capacity: number,
): { value: number; chosen: number[] } {
    const order = items
        .map((item, index) => ({
            index,
            ratio: item.weight === 0 ? Number.POSITIVE_INFINITY : item.value / item.weight,
        }))
        .sort((left, right) => right.ratio - left.ratio || left.index - right.index);
    let weight = 0;
    let value = 0;
    const chosen: number[] = [];
    for (const { index } of order) {
        const item = items[index] as KnapsackItem;
        if (weight + item.weight > capacity) continue;
        weight += item.weight;
        value += item.value;
        chosen.push(index);
    }
    return { value, chosen: chosen.sort((a, b) => a - b) };
}

/**
 * Run subgradient optimization on the Lagrangian dual.
 *
 * @param problem Items, capacity, and an optional iteration budget.
 * @returns The best upper bound, the best feasible value, and the trace.
 */
export function solveLagrangian(problem: LagrangianProblem): LagrangianSolution {
    const items = problem.items;
    const capacity = problem.capacity;
    const iterations = Math.max(1, problem.iterations ?? 60);
    const greedy = greedyIncumbent(items, capacity);
    let bestFeasible = greedy.value;
    let bestItems = greedy.chosen;
    let upperBound = Number.POSITIVE_INFINITY;
    let lambda = 0;

    const events: LagEvent[] = [
        { kind: "start", lambda, incumbent: bestFeasible },
        { kind: "relax", lambda },
    ];

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const selected: number[] = [];
        let weight = 0;
        let value = 0;
        items.forEach((item, index) => {
            if (item.value - lambda * item.weight > 0) {
                selected.push(index);
                weight += item.weight;
                value += item.value;
            }
        });
        events.push({ kind: "select", selected: [...selected], weight, value, lambda });

        const bound = value + lambda * (capacity - weight);
        upperBound = Math.min(upperBound, bound);
        events.push({ kind: "bound", bound, upper: upperBound, lambda });

        const feasible = weight <= capacity;
        if (feasible && value > bestFeasible) {
            bestFeasible = value;
            bestItems = [...selected];
        }
        events.push({ kind: "feasible", feasible, value, weight, incumbent: bestFeasible });

        const subgradient = weight - capacity;
        if (subgradient === 0) {
            events.push({ kind: "subgradient", subgradient, step: 0, lambda });
            break;
        }
        const gap = Math.max(0, upperBound - bestFeasible);
        const step =
            gap > 0 ? (1.5 * gap) / (subgradient * subgradient) : 0.05 / Math.sqrt(iteration + 1);
        events.push({ kind: "subgradient", subgradient, step, lambda });
        lambda = Math.max(0, lambda + step * subgradient);
        events.push({ kind: "update", lambda });
    }

    events.push({
        kind: "done",
        upper: upperBound,
        incumbent: bestFeasible,
        bestItems: [...bestItems],
    });
    return { upperBound, bestFeasible, bestItems, lambda, events };
}

function makeBars(
    items: KnapsackItem[],
    selected: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${item.value}/${item.weight}`,
        value: item.value,
        state: states.get(index) ?? (selected.has(index) ? "path" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, weight: item.weight },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const problem =
        input && typeof input === "object" && Array.isArray((input as LagrangianProblem).items)
            ? (input as LagrangianProblem)
            : defaultProblem;
    const solution = solveLagrangian(problem);
    const items = problem.items;
    let step = 0;
    let selected = new Set<number>();

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(items, selected, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                capacity: problem.capacity,
                upper: solution.upperBound,
                incumbent: solution.bestFeasible,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(new Map(), `Start with a greedy incumbent of value ${event.incumbent}.`, 0, {
                lambda: event.lambda,
            });
        } else if (event.kind === "relax") {
            yield emit(
                new Map(),
                `Relax the capacity constraint with multiplier λ = ${event.lambda.toFixed(3)}.`,
                1,
                {
                    lambda: event.lambda,
                },
            );
        } else if (event.kind === "select") {
            selected = new Set(event.selected);
            yield emit(
                new Map(
                    event.selected.map((index) => [index, "comparing"] as [number, EntityState]),
                ),
                `λ = ${event.lambda.toFixed(3)}: select items with value − λ·weight > 0 (value ${event.value}, weight ${event.weight}).`,
                2,
                { lambda: event.lambda, weight: event.weight },
            );
        } else if (event.kind === "bound") {
            yield emit(
                new Map(),
                `L(λ) = ${event.bound.toFixed(3)} is an upper bound; best so far ${event.upper.toFixed(3)}.`,
                3,
                { bound: event.bound, upper: event.upper },
            );
        } else if (event.kind === "feasible") {
            yield emit(
                new Map(),
                event.feasible
                    ? `Selection fits the capacity; incumbent is now ${event.incumbent}.`
                    : `Selection weighs ${event.weight} > ${problem.capacity}; it cannot update the incumbent.`,
                4,
                { feasible: event.feasible, incumbent: event.incumbent },
            );
        } else if (event.kind === "subgradient") {
            yield emit(
                new Map(),
                `Subgradient g = ${event.subgradient}; step ${event.step.toFixed(4)}.`,
                5,
                { subgradient: event.subgradient, step: event.step },
            );
        } else if (event.kind === "update") {
            yield emit(new Map(), `Update λ to ${event.lambda.toFixed(3)} and repeat.`, 6, {
                lambda: event.lambda,
            });
        } else {
            selected = new Set(event.bestItems);
            const states = new Map<number, EntityState>(
                event.bestItems.map((index) => [index, "sorted"]),
            );
            yield emit(
                states,
                `Done: best upper bound ${event.upper.toFixed(3)}, best feasible value ${event.incumbent}.`,
                7,
                { upper: event.upper, incumbent: event.incumbent },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "lagrangian-relaxation",
    name: "Lagrangian Relaxation",
    category: "searching",
    complexity: { time: "O(iterations·n)", space: "O(n)" },
    defaultInput: defaultProblem,
    visualType: "array",
    run,
    pseudocode: [
        "start with multiplier λ = 0 and a feasible incumbent from a greedy pass",
        "relax the capacity constraint with the penalty λ",
        "for the current λ, pick each item when value − λ·weight > 0",
        "evaluate L(λ) = Σ(value − λ·weight)x + λ·capacity, an upper bound",
        "if the relaxed selection is feasible, update the incumbent",
        "compute the subgradient g = Σ weight·x − capacity",
        "update λ ← max(0, λ + step·g) and repeat",
        "done: return the best upper bound and the best feasible value",
    ],
    education: {
        intuition:
            "A knapsack is easy without the capacity constraint and hard with it. Pricing the capacity at λ per unit of weight folds the constraint into the objective: for a fixed price the best subset is chosen item by item. Raising the price discourages heavy items, lowering it encourages them, and the best bound over all prices is the tightest certificate we can get this way.",
        invariants: [
            "For every λ ≥ 0, L(λ) is at least the value of any feasible subset.",
            "The incumbent always satisfies the capacity, so it is a valid lower bound.",
            "The subgradient is the signed capacity violation of the relaxed selection.",
        ],
        correctness:
            "For any feasible x*, λ(C − Σw x*) ≥ 0 because λ ≥ 0 and the capacity is respected, so L(λ) ≥ Σv x* + λ(C − Σw x*) ≥ Σv x*. Hence every L(λ) is an upper bound, and the best one dominates the optimum. The incumbent is a feasible subset, so its value is a lower bound. Subgradient steps reduce the bound on average but do not guarantee closure of the dual gap.",
        complexityRationale:
            "Each iteration scans the n items once to build the relaxed selection and once to evaluate it, so the cost is O(n) per iteration and O(iterations · n) overall. Only the item list and incumbent are stored, O(n).",
        uses: [
            "Bounding in branch and bound for knapsack, set covering, and scheduling",
            "Decomposition of large integer programs with coupling constraints",
            "Teaching duality, subgradients, and the integrality gap",
        ],
        references: [
            "Held and Karp, The Traveling-Salesman Problem and Minimum Spanning Trees, Operations Research, 1970",
            "Fisher, The Lagrangian Relaxation Method for Solving Integer Programming Problems, Management Science, 1981",
        ],
        workedExample:
            "With items (2,3), (3,4), (4,5), (5,6) and capacity 5, greedy takes the first two for value 7. At λ = 0 all items are selected, giving L(0) = 18. Increasing λ drops the heavy items and the bound falls toward 7, the true optimum, while the incumbent stays 7.",
    },
};

export default module;
