/**
 * moea-d.ts – MOEA/D
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MOEA/D (Multi-objective Evolutionary Algorithm based on Decomposition), by
 * Zhang and Li, turns a multi-objective problem into several single-objective
 * ones. It spreads N weight vectors across the objective simplex, assigns one
 * individual to each weight, and scores an individual with a scalarization –
 * here the Tchebycheff distance
 *
 *   g(x | w, z*) = max_k  w_k · |f_k(x) − z*_k|
 *
 * where z* is the ideal point (the best value seen so far for each objective).
 * Each subproblem only competes with its neighbors: it recombines two neighbor
 * individuals into y and lets y replace any neighbor whose scalarized value it
 * improves. Neighboring weights are similar, so good solutions spread along
 * the Pareto front instead of all collapsing onto one point.
 *
 * The demo optimizes f₁(x) = (x − 2)² and f₂(x) = (x + 2)² on one variable
 * x ∈ [−4, 4]; the Pareto set is x ∈ [−2, 2].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(G · N · T) evaluations for G generations, N subproblems and a
 *          neighborhood of size T
 *   Space: O(N) for individuals, weights and the ideal point
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current individual is YELLOW (active).
 *   - Neighbors whose scalar value is being compared are PINK (highlight).
 *   - A subproblem that gets replaced flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Decomposition-based: one scalar problem per weight vector.
 *   - Local mating and replacement keep diversity without an explicit
 *     crowding distance.
 *   - Deterministic in this demo: recombination and perturbation depend only
 *     on the generation and the subproblem index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One initial individual per weight vector. */
const INITIAL = [-3.5, -2.4, -1.2, 0.3, 1.5, 3.0];
/** Number of generations the demo runs. */
const GENERATIONS = 4;
/** Decision space bound. */
const LIMIT = 4;

const clamp = (value: number): number => Math.max(-LIMIT, Math.min(LIMIT, value));
const objectiveOne = (x: number): number => (x - 2) ** 2;
const objectiveTwo = (x: number): number => (x + 2) ** 2;

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The decision values to display.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with zeroed positions for the layout engine.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The MOEA/D generator.
 *
 * @param input Optional initial individuals (one per subproblem).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values =
        Array.isArray(input) && input.length > 1
            ? (input as number[]).map((value) => clamp(Number(value)))
            : [...INITIAL];
    const size = values.length;

    // Weight vectors spread evenly from (0, 1) to (1, 0).
    const weights: number[][] = Array.from({ length: size }, (_, index) => [
        size === 1 ? 0.5 : index / (size - 1),
        size === 1 ? 0.5 : 1 - index / (size - 1),
    ]);

    // A neighborhood is the subproblem itself plus up to two neighbors on
    // each side of the weight line.
    const neighborhood = (index: number): number[] => {
        const members = new Set<number>([index]);
        const reach = Math.min(2, size - 1);
        for (let offset = 1; offset <= reach; offset += 1) {
            members.add((index - offset + size) % size);
            members.add((index + offset) % size);
        }
        return [...members].sort((a, b) => a - b);
    };

    // The ideal point starts as the best objective values in the population.
    const ideal = [Math.min(...values.map(objectiveOne)), Math.min(...values.map(objectiveTwo))];

    const tchebycheff = (x: number, weight: number[]): number =>
        Math.max(
            (weight[0] ?? 0) * Math.abs(objectiveOne(x) - ideal[0]!),
            (weight[1] ?? 0) * Math.abs(objectiveTwo(x) - ideal[1]!),
        );

    let step = 0;
    let generation = 0;
    let evaluations = 0;
    let replacements = 0;

    const build = (
        display: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | number[][]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(display, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                generation,
                evaluations,
                replacements,
                ideal: [...ideal],
                weights: weights.map((weight) => [...weight]),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    // Frame 0: the initial population, one individual per weight.
    yield build(values, new Map(), "Initial population – one individual per weight vector.", 0, {
        values: [...values],
    });

    // Frame for the ideal point.
    yield build(
        values,
        new Map(),
        `Ideal point initialized to (${ideal[0]!.toFixed(2)}, ${ideal[1]!.toFixed(2)}).`,
        1,
        { values: [...values] },
    );

    while (generation < GENERATIONS) {
        for (let i = 0; i < size; i += 1) {
            const pool = neighborhood(i).filter((index) => index !== i);
            const first = pool[0] ?? i;
            const second = pool[1] ?? first;

            // --- Recombine two neighbors, then perturb deterministically.
            const midpoint = ((values[first] ?? 0) + (values[second] ?? 0)) / 2;
            const y = clamp(midpoint + (((generation * 5 + i * 7) % 7) - 3) * 0.1);
            evaluations += 1;
            yield build(
                values,
                new Map<number, EntityState>([
                    [i, "active"],
                    [first, "highlight"],
                    [second, "highlight"],
                ]),
                `Subproblem ${i}: recombined neighbors ${first} and ${second} into ${y.toFixed(2)}.`,
                2,
                { subproblem: i, candidate: y, values: [...values] },
            );

            // --- Update the ideal point.
            ideal[0] = Math.min(ideal[0]!, objectiveOne(y));
            ideal[1] = Math.min(ideal[1]!, objectiveTwo(y));
            yield build(
                values,
                new Map(),
                `Ideal point after evaluating ${y.toFixed(2)}: (${ideal[0]!.toFixed(2)}, ${ideal[1]!.toFixed(2)}).`,
                3,
                { subproblem: i, candidate: y, values: [...values] },
            );

            // --- Scalarize the candidate and the neighbors.
            const neighbors = neighborhood(i);
            const candidateScores = neighbors.map((j) => tchebycheff(y, weights[j] ?? [0, 0]));
            const neighborScores = neighbors.map((j) =>
                tchebycheff(values[j] ?? 0, weights[j] ?? [0, 0]),
            );
            yield build(
                values,
                new Map<number, EntityState>(
                    neighbors.map((j) => [j, "highlight"] as [number, EntityState]),
                ),
                `Tchebycheff scores for ${y.toFixed(2)}: ${candidateScores.map((score) => score.toFixed(2)).join(", ")}.`,
                4,
                {
                    subproblem: i,
                    candidate: y,
                    candidateScores,
                    neighborScores,
                    values: [...values],
                },
            );

            // --- Replace any neighbor the candidate improves.
            for (let k = 0; k < neighbors.length; k += 1) {
                const j = neighbors[k] ?? 0;
                if ((candidateScores[k] ?? Infinity) <= (neighborScores[k] ?? Infinity)) {
                    values[j] = y;
                    replacements += 1;
                    yield build(
                        values,
                        new Map([[j, "swapped"]]),
                        `Candidate ${y.toFixed(2)} replaced subproblem ${j}.`,
                        5,
                        { subproblem: i, replaced: j, candidate: y, values: [...values] },
                    );
                }
            }
        }

        generation += 1;
        yield build(values, new Map(), `Generation ${generation} complete.`, 6, {
            values: [...values],
        });
    }

    // Final report: recompute the scalarized values with the final ideal point.
    const finalScores = weights.map((weight, index) =>
        Math.max(
            (weight[0] ?? 0) * Math.abs(objectiveOne(values[index] ?? 0) - ideal[0]!),
            (weight[1] ?? 0) * Math.abs(objectiveTwo(values[index] ?? 0) - ideal[1]!),
        ),
    );
    yield build(
        values,
        new Map<number, EntityState>(
            values.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done – ${replacements} replacements; final Tchebycheff scores ${finalScores.map((score) => score.toFixed(2)).join(", ")}.`,
        7,
        { values: [...values], finalScores },
    );
}

/** The MOEA/D module, registered with the engine. */
const module: AlgorithmModule = {
    id: "moea-d",
    name: "MOEA/D",
    category: "searching",
    complexity: { time: "O(G·N·T)", space: "O(N)" },
    defaultInput: INITIAL,
    visualType: "array",
    run,
    pseudocode: [
        "start: spread N weight vectors across the simplex and give each a individual",
        "compute the ideal point z* as the best value seen for each objective",
        "for each subproblem i: recombine two neighbors' individuals into y",
        "evaluate y and update z* with any improvement",
        "scalarize with the Tchebycheff distance max_k w_k·|f_k − z*_k|",
        "for each neighbor j of i: if y beats its individual under w_j, replace it",
        "repeat for a fixed number of generations",
        "done: return the population; its non-dominated members approximate the Pareto set",
    ],
    education: {
        intuition:
            "A multi-objective problem can be chopped into many single-objective ones by picking a trade-off direction, a weight vector. Each direction gets its own individual. Directions that point in similar ways compete with each other: a new candidate is scored against each neighbor's weight and replaces whichever neighbor it improves. Over time the individuals spread along the Pareto front, one per trade-off, and the ideal point keeps the scoring honest as better objective values appear.",
        invariants: [
            "The ideal point is componentwise no worse than any evaluated solution.",
            "A subproblem's individual only changes when the candidate's scalarized value is no worse under that subproblem's weight.",
            "Each individual is evaluated against the weights of its own neighborhood, so distant trade-offs never overwrite each other.",
        ],
        correctness:
            "For a fixed weight and ideal point, the Tchebycheff scalarization is minimized exactly on the Pareto front when the weight points toward that solution. Replacement is monotone: g_j only decreases, so each subproblem's stored value is the best it has seen for its weight. Since the ideal point only improves, scores are always lower bounds of the true distance. The final population therefore holds one locally optimal trade-off per weight, and its non-dominated members approximate the Pareto set; none of them can be improved in one objective without worsening another within its neighborhood.",
        complexityRationale:
            "Each generation visits N subproblems, and each does O(T) scalarization and replacement work for a neighborhood of size T, so O(G·N·T) total evaluations. Storage is one individual, one weight and one scalar value per subproblem, O(N), plus the constant-size ideal point.",
        uses: [
            "Multi-objective engineering and scheduling problems",
            "Neural architecture search with accuracy and cost trade-offs",
            "Any Pareto optimization where a decomposition is cheaper than full non-dominated sorting",
        ],
        references: [
            "Zhang, Q. and Li, H. (2007). MOEA/D: A multiobjective evolutionary algorithm based on decomposition.",
            "Deb, K. (2001). Multi-Objective Optimization Using Evolutionary Algorithms.",
            "Miettinen, K. (1999). Nonlinear Multiobjective Optimization (Tchebycheff scalarization).",
        ],
        workedExample:
            "With weights (0.5, 0.5), ideal (1, 4), and candidates x = 0 and x = 1: g(0) = max(0.5·|4−1|, 0.5·|4−4|) = 1.5 and g(1) = max(0.5·|1−1|, 0.5·|9−4|) = 2.5. The candidate 0 wins under this weight, so a neighbor holding 1 would be replaced by 0.",
    },
};

export default module;
