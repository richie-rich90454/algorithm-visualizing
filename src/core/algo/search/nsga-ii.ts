/**
 * nsga-ii.ts – NSGA-II
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NSGA-II (Non-dominated Sorting Genetic Algorithm II), by Deb, Pratap,
 * Agarwal and Meyarivan, is the classic elitist multi-objective evolutionary
 * algorithm. Instead of a single fitness value, every individual is judged by
 *
 *   1. its Pareto front rank – front 1 is non-dominated, front 2 is
 *      non-dominated once front 1 is removed, and so on; and
 *   2. its crowding distance – how isolated it is inside its front, computed
 *      from the gaps to its neighbors along each objective.
 *
 * Parents are chosen by binary tournament (lower rank wins, ties go to the
 * more isolated individual), recombined into offspring, and then parents and
 * offspring are merged and truncated back to N individuals. Truncation keeps
 * whole fronts in order and cuts the last front by crowding distance, which
 * spreads the population along the Pareto set instead of clustering it.
 *
 * The demo optimizes two conflicting objectives on one variable:
 *   f₁(x) = (x − 2)²   and   f₂(x) = (x + 2)²,
 * whose Pareto set is the interval x ∈ [−2, 2].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N²) per generation for the non-dominated sort, O(N log N) for
 *          the crowding distances
 *   Space: O(N) for the population and its ranks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rank-1 individuals are GREEN (sorted), rank 2 PINK (highlight),
 *     rank 3 BLUE (visited), the rest IDLE.
 *   - The individual selected as a parent flashes YELLOW (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Elitist: the best fronts survive into the next generation.
 *   - Approximates a whole Pareto front in one run, not a single optimum.
 *   - Deterministic here: all variation is a fixed formula of the generation
 *     and index, so the same input always yields the same frames.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Search interval for the decision variable x. */
const LIMIT = 4;
/** Initial decision values, deliberately clustered. */
const INITIAL = [-3.5, -2.2, -1.1, 0.4, 1.3, 2.4, 3.1, 3.8];
/** Number of generations the demo runs. */
const GENERATIONS = 4;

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

/** True when individual `a` weakly dominates `b` and strictly beats it somewhere. */
function dominates(a: number, b: number): boolean {
    const a1 = objectiveOne(a);
    const a2 = objectiveTwo(a);
    const b1 = objectiveOne(b);
    const b2 = objectiveTwo(b);
    return a1 <= b1 && a2 <= b2 && (a1 < b1 || a2 < b2);
}

/**
 * Fast non-dominated sort – the O(N²) version used by the original paper for
 * small populations. Returns one array of indices per Pareto front.
 */
function nonDominatedSort(values: number[]): number[][] {
    const dominated = values.map(() => [] as number[]);
    const dominatedBy = values.map(() => 0);

    for (let i = 0; i < values.length; i += 1) {
        for (let j = 0; j < values.length; j += 1) {
            if (i === j) {
                continue;
            }
            if (dominates(values[i] ?? 0, values[j] ?? 0)) {
                dominated[i]?.push(j);
            } else if (dominates(values[j] ?? 0, values[i] ?? 0)) {
                dominatedBy[i] = (dominatedBy[i] ?? 0) + 1;
            }
        }
    }

    const fronts: number[][] = [];
    let current = values
        .map((_, index) => index)
        .filter((index) => (dominatedBy[index] ?? 0) === 0);
    while (current.length > 0) {
        fronts.push(current);
        const next: number[] = [];
        for (const p of current) {
            for (const q of dominated[p] ?? []) {
                dominatedBy[q] = (dominatedBy[q] ?? 0) - 1;
                if (dominatedBy[q] === 0) {
                    next.push(q);
                }
            }
        }
        current = next;
    }
    return fronts;
}

/** Crowding distance for every member of a front, keyed by population index. */
function crowdingDistance(front: number[], values: number[]): Map<number, number> {
    const distance = new Map<number, number>();
    for (const index of front) {
        distance.set(index, 0);
    }
    if (front.length <= 2) {
        for (const index of front) {
            distance.set(index, Infinity);
        }
        return distance;
    }

    for (const objective of [objectiveOne, objectiveTwo]) {
        const ordered = [...front].sort(
            (a, b) => objective(values[a] ?? 0) - objective(values[b] ?? 0) || a - b,
        );
        const first = ordered[0] ?? 0;
        const last = ordered[ordered.length - 1] ?? 0;
        const span = objective(values[last] ?? 0) - objective(values[first] ?? 0);
        distance.set(first, Infinity);
        distance.set(last, Infinity);
        if (span === 0) {
            continue;
        }
        for (let k = 1; k < ordered.length - 1; k += 1) {
            const previous = ordered[k - 1] ?? 0;
            const current = ordered[k] ?? 0;
            const next = ordered[k + 1] ?? 0;
            const gap = objective(values[next] ?? 0) - objective(values[previous] ?? 0);
            distance.set(current, (distance.get(current) ?? 0) + gap / span);
        }
    }
    return distance;
}

/**
 * The NSGA-II generator.
 *
 * @param input Optional population override (an array of decision values).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    let population =
        Array.isArray(input) && input.length > 1
            ? (input as number[]).map((value) => clamp(Number(value)))
            : [...INITIAL];

    let step = 0;
    let generation = 0;
    let evaluations = 0;

    const build = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[] | number[][]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(values, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { generation, evaluations, ...meta },
        };
        step += 1;
        return frame;
    };

    const rankStates = (ranks: number[]): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        ranks.forEach((rank, index) => {
            states.set(
                index,
                rank === 0 ? "sorted" : rank === 1 ? "highlight" : rank === 2 ? "visited" : "idle",
            );
        });
        return states;
    };

    // Frame 0: the initial population.
    yield build(population, new Map(), "Initial population – evaluate both objectives.", 0, {
        values: [...population],
    });

    const size = population.length;

    while (generation < GENERATIONS) {
        evaluations += population.length;

        // --- 1. Non-dominated sort of the current population.
        const fronts = nonDominatedSort(population);
        const ranks = new Array<number>(population.length).fill(0);
        fronts.forEach((front, rank) => {
            for (const index of front) {
                ranks[index] = rank;
            }
        });
        yield build(
            population,
            rankStates(ranks),
            `Generation ${generation + 1}: ${fronts.length} Pareto fronts, front 1 has ${fronts[0]?.length ?? 0} members.`,
            1,
            {
                fronts: fronts.map((front) => [...front]),
                ranks: [...ranks],
                values: [...population],
            },
        );

        // --- 2. Crowding distance inside every front.
        const crowding = new Array<number>(population.length).fill(0);
        fronts.forEach((front) => {
            for (const [index, distance] of crowdingDistance(front, population)) {
                crowding[index] = distance;
            }
        });
        yield build(
            population,
            rankStates(ranks),
            "Crowding distances computed – boundary individuals get infinity.",
            2,
            { crowding: [...crowding], ranks: [...ranks], values: [...population] },
        );

        // --- 3. Binary tournament: lower rank, then larger crowding.
        const parents: number[] = [];
        for (let k = 0; k < size; k += 1) {
            const a = (2 * k) % size;
            const b = (2 * k + 1) % size;
            const better =
                (ranks[a] ?? 0) < (ranks[b] ?? 0) ||
                ((ranks[a] ?? 0) === (ranks[b] ?? 0) && (crowding[a] ?? 0) >= (crowding[b] ?? 0))
                    ? a
                    : b;
            parents.push(population[better] ?? 0);
        }
        yield build(
            parents,
            new Map<number, EntityState>(
                parents.map((_, index) => [index, "active"] as [number, EntityState]),
            ),
            "Binary tournament selected eight parents.",
            3,
            { parents: [...parents] },
        );

        // --- 4. Crossover and mutation, fully deterministic.
        const offspring: number[] = [];
        for (let k = 0; k < size / 2; k += 1) {
            const first = parents[2 * k] ?? 0;
            const second = parents[2 * k + 1] ?? 0;
            const midpoint = (first + second) / 2;
            const deltaA = ((((generation + 1) * 7 + k * 5) % 7) - 3) * 0.12;
            const deltaB = ((((generation + 1) * 11 + k * 3) % 7) - 3) * 0.12;
            offspring.push(clamp(midpoint + deltaA));
            offspring.push(clamp(midpoint + deltaB));
        }
        yield build(
            offspring,
            new Map<number, EntityState>(
                offspring.map((_, index) => [index, "comparing"] as [number, EntityState]),
            ),
            "Crossover plus mutation produced eight offspring.",
            4,
            { offspring: [...offspring] },
        );

        // --- 5. Merge and truncate: keep whole fronts, cut the last by crowding.
        const merged = [...population, ...offspring];
        const mergedFronts = nonDominatedSort(merged);
        const mergedRanks = new Array<number>(merged.length).fill(0);
        mergedFronts.forEach((front, rank) => {
            for (const index of front) {
                mergedRanks[index] = rank;
            }
        });
        const survivors: number[] = [];
        for (const front of mergedFronts) {
            if (survivors.length + front.length <= size) {
                for (const index of front) {
                    survivors.push(merged[index] ?? 0);
                }
            } else {
                const distance = crowdingDistance(front, merged);
                const ordered = [...front].sort(
                    (a, b) => (distance.get(b) ?? 0) - (distance.get(a) ?? 0) || a - b,
                );
                for (const index of ordered.slice(0, size - survivors.length)) {
                    survivors.push(merged[index] ?? 0);
                }
                break;
            }
        }
        population = survivors;
        generation += 1;

        const survivorFronts = nonDominatedSort(population);
        const survivorRanks = new Array<number>(population.length).fill(0);
        survivorFronts.forEach((front, rank) => {
            for (const index of front) {
                survivorRanks[index] = rank;
            }
        });

        yield build(
            population,
            rankStates(survivorRanks),
            "Merged parents and offspring, then kept the best eight.",
            5,
            { values: [...population] },
        );
        yield build(
            population,
            new Map(),
            `Generation ${generation} complete – repeat for ${GENERATIONS - generation} more.`,
            6,
            { values: [...population] },
        );
    }

    const finalFronts = nonDominatedSort(population);
    const finalRanks = new Array<number>(population.length).fill(0);
    finalFronts.forEach((front, rank) => {
        for (const index of front) {
            finalRanks[index] = rank;
        }
    });
    yield build(
        population,
        rankStates(finalRanks),
        `Done – front 1 has ${finalFronts[0]?.length ?? 0} individuals approximating x ∈ [-2, 2].`,
        7,
        {
            fronts: finalFronts.map((front) => [...front]),
            ranks: [...finalRanks],
            values: [...population],
        },
    );
}

/** The NSGA-II module, registered with the engine. */
const module: AlgorithmModule = {
    id: "nsga-ii",
    name: "NSGA-II",
    category: "searching",
    complexity: { time: "O(N²)", space: "O(N)" },
    defaultInput: INITIAL,
    visualType: "array",
    run,
    pseudocode: [
        "start: initialize N individuals and evaluate both objectives",
        "fast non-dominated sort: assign each individual its Pareto front rank",
        "within each front, compute the crowding distance from neighbor gaps",
        "binary tournament: prefer the lower rank, then the larger crowding distance",
        "crossover and mutate the selected pairs to build N offspring",
        "merge parents and offspring, then keep the best N by rank and crowding",
        "repeat for a fixed number of generations",
        "done: return the final population; front 1 approximates the Pareto set",
    ],
    education: {
        intuition:
            "With two conflicting goals there is rarely one best answer, only a trade-off curve. NSGA-II keeps a population spread along that curve by sorting it into layers: the first layer is everything nobody beats, the next is everything nobody beats once the first is removed, and so on. Inside a layer it prefers isolated points so the population covers the curve instead of piling up in one spot. Parents are picked by comparing layer and isolation, and the best layers survive into the next generation.",
        invariants: [
            "Every individual in front k is dominated by at least one individual in an earlier front.",
            "Crowding distance is non-negative and infinite for the extremes of a front.",
            "Truncation never discards a whole front while an earlier front still has room.",
        ],
        correctness:
            "The non-dominated sort partitions the population into layers where no member of a front dominates another, and every later front is dominated by an earlier one. Keeping fronts in order therefore preserves the best achievable trade-offs. Crowding distance is a sum of normalized neighbor gaps, so cutting the last front at its largest distances keeps the most spread-out subset. Together, rank plus crowding define a total preference order, and the merge-and-truncate step never loses the elite, so the approximation can only improve or stay the same across generations.",
        complexityRationale:
            "The pairwise dominance test in the non-dominated sort is O(N²) per generation. Crowding distances sort each front twice, O(N log N) overall. Space is O(N) for the population, ranks and distances, all overwritten each generation.",
        uses: [
            "Engineering design with several competing objectives",
            "Hyperparameter tuning where accuracy and latency trade off",
            "Portfolio and scheduling problems with multiple criteria",
        ],
        references: [
            "Deb, K., Pratap, A., Agarwal, S., and Meyarivan, T. (2002). A fast and elitist multiobjective genetic algorithm: NSGA-II.",
            "Srinivas, N. and Deb, K. (1994). Multi-objective optimization using non-dominated sorting in genetic algorithms.",
            "Coello Coello, C. A., Lamont, G. B., and van Veldhuizen, D. A. (2007). Evolutionary Algorithms for Solving Multi-Objective Problems.",
        ],
        workedExample:
            "With x = [-1, 0, 1, 3] and objectives (x-2)² and (x+2)², the points are (9,1), (4,4), (1,9), (1,25). Front 1 is [-1, 0, 1] because 3 is dominated by 1; front 2 is [3]. Crowding sorts front 1 by the first objective as -1 < 0 < 1, so the ends -1 and 1 get infinity and 0 gets the normalized gap between them.",
    },
};

export default module;
