/**
 * artificial-bee-colony.ts – Artificial Bee Colony
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Artificial bee colony (ABC) searches a numeric landscape with three kinds
 * of agents. Employed bees exploit the food source they own by testing a
 * neighboring position and keeping it only if it is better. Onlooker bees
 * choose sources with probability proportional to fitness and exploit them
 * too, concentrating effort where the payoff is high. Scout bees abandon a
 * source that has failed to improve for a fixed number of trials and replace
 * it with a random position, which restores exploration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cycles × colony size)
 *   Space: O(colony size) for the sources and trial counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective value at every integer position.
 *   - The best source is GREEN (sorted), the source under test is YELLOW
 *     (comparing), and the other sources are BLUE (visited).
 *   - Scout replacements appear at a fresh position marked PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Greedy exploitation makes each source's fitness monotone between scouts.
 *   - The trial limit balances exploitation against exploration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;
const COLONY = 5;

/** Multimodal objective with a few local minima. */
function objective(x: number): number {
    return (x - 11) * (x - 11) + 6 * Math.sin(x * 0.8) + 0.2 * x;
}

/** Deterministic Park–Miller generator. */
function makeRng(seed: number): () => number {
    let state = seed % 2147483647;
    if (state <= 0) {
        state += 2147483646;
    }
    return () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };
}

function makeBars(
    sources: number[],
    best: number,
    active: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const sourceStates = new Map<number, EntityState>();
    for (const source of sources) {
        sourceStates.set(source, "visited");
    }
    sourceStates.set(best, "sorted");
    if (active >= 0) {
        sourceStates.set(active, "comparing");
    }
    for (const [index, state] of states) {
        sourceStates.set(index, state);
    }
    return Array.from({ length: SIZE }, (_, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(index),
        value: objective(index),
        state: sourceStates.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, fitness: objective(index) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cycles?: number; limit?: number } | null) ?? {};
    const cycles = Math.max(1, Math.min(10, Math.floor(task.cycles ?? 5)));
    const limit = Math.max(1, Math.min(8, Math.floor(task.limit ?? 3)));
    const rand = makeRng(13579);

    let step = 0;
    const sources: number[] = [];
    for (let index = 0; index < COLONY; index += 1) {
        sources.push(Math.floor(rand() * SIZE));
    }
    const trials = sources.map(() => 0);
    let best = sources.reduce((a, b) => (objective(b) < objective(a) ? b : a), sources[0] ?? 0);

    const emit = (
        active: number,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(sources, best, active, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                best,
                bestFitness: objective(best),
                sources: [...sources],
                trials: [...trials],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        -1,
        `Colony initialized at [${sources.join(", ")}]; best x=${best} with f=${objective(best).toFixed(2)}.`,
        0,
    );
    yield emit(
        best,
        `Fitness of every source evaluated; best is x=${best} with f=${objective(best).toFixed(2)}.`,
        1,
    );

    for (let cycle = 0; cycle < cycles; cycle += 1) {
        // Employed bees: each source tests one neighbor.
        for (let bee = 0; bee < COLONY; bee += 1) {
            const source = sources[bee] ?? 0;
            const direction = rand() < 0.5 ? -1 : 1;
            const neighbor = Math.max(0, Math.min(SIZE - 1, source + direction));
            yield emit(
                source,
                `Cycle ${cycle + 1}, employed bee ${bee}: test x=${neighbor} against x=${source}.`,
                2,
            );

            if (objective(neighbor) < objective(source)) {
                sources[bee] = neighbor;
                trials[bee] = 0;
                yield emit(
                    neighbor,
                    `Employed bee ${bee} keeps x=${neighbor} (f=${objective(neighbor).toFixed(2)}).`,
                    3,
                    new Map([[neighbor, "highlight"]]),
                );
            } else {
                trials[bee] = (trials[bee] ?? 0) + 1;
                yield emit(
                    source,
                    `Employed bee ${bee} discards x=${neighbor}; trials for x=${source} = ${trials[bee]}.`,
                    3,
                );
            }
            if (objective(sources[bee] ?? source) < objective(best)) {
                best = sources[bee] ?? source;
            }
        }

        // Onlooker bees: roulette selection on fitness, then a neighbor test.
        const weights = sources.map(
            (source) => 1 / (1 + objective(source) - Math.min(...sources.map(objective))),
        );
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        for (let bee = 0; bee < COLONY; bee += 1) {
            let ticket = rand() * total;
            let chosen = 0;
            for (let index = 0; index < COLONY; index += 1) {
                ticket -= weights[index] ?? 0;
                if (ticket <= 0) {
                    chosen = index;
                    break;
                }
            }
            const source = sources[chosen] ?? 0;
            yield emit(
                source,
                `Onlooker bee ${bee} picks source ${chosen} at x=${source} (weight ${(weights[chosen] ?? 0).toFixed(2)}).`,
                4,
            );

            const direction = rand() < 0.5 ? -1 : 1;
            const neighbor = Math.max(0, Math.min(SIZE - 1, source + direction));
            if (objective(neighbor) < objective(source)) {
                sources[chosen] = neighbor;
                trials[chosen] = 0;
                yield emit(
                    neighbor,
                    `Onlooker bee ${bee} improves source ${chosen} to x=${neighbor}.`,
                    5,
                    new Map([[neighbor, "highlight"]]),
                );
            } else {
                trials[chosen] = (trials[chosen] ?? 0) + 1;
                yield emit(
                    source,
                    `Onlooker bee ${bee} finds no improvement at x=${source}; trials = ${trials[chosen]}.`,
                    5,
                );
            }
            if (objective(sources[chosen] ?? source) < objective(best)) {
                best = sources[chosen] ?? source;
            }
        }

        // Scouts: abandon exhausted sources.
        for (let bee = 0; bee < COLONY; bee += 1) {
            if ((trials[bee] ?? 0) > limit) {
                yield emit(
                    sources[bee] ?? 0,
                    `Source ${bee} at x=${sources[bee]} is exhausted after ${trials[bee]} trials.`,
                    6,
                );
                const fresh = Math.floor(rand() * SIZE);
                sources[bee] = fresh;
                trials[bee] = 0;
                if (objective(fresh) < objective(best)) {
                    best = fresh;
                }
                yield emit(
                    fresh,
                    `Scout bee ${bee} replaces it with a random source x=${fresh}.`,
                    7,
                    new Map([[fresh, "highlight"]]),
                );
            }
        }

        yield emit(
            best,
            `Cycle ${cycle + 1} complete; best x=${best} with f=${objective(best).toFixed(2)}.`,
            8,
        );
    }

    yield emit(best, `Done: best x=${best} with f=${objective(best).toFixed(2)}.`, 9);
}

const module: AlgorithmModule = {
    id: "artificial-bee-colony",
    name: "Artificial Bee Colony",
    category: "searching",
    complexity: { time: "O(cycles × colony size)", space: "O(colony size)" },
    defaultInput: { cycles: 5, limit: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize food sources at scattered positions",
        "evaluate the fitness of every food source",
        "employed bees try a neighbor of their source",
        "keep the neighbor only if its fitness is higher",
        "onlooker bees choose rich sources proportionally to fitness",
        "onlookers search around the chosen source like employed bees",
        "count a source as exhausted when it stops improving",
        "scouts replace exhausted sources with random positions",
        "remember the best source found in any cycle",
        "done: report the best position and its fitness",
    ],
    education: {
        intuition:
            "A bee colony balances digging where the nectar already is against flying somewhere new. Employed bees do the digging, onlooker bees follow the richest reports, and scouts go exploring when a patch runs dry. In optimization the nectar is a low objective value, and the three behaviors together give a simple swarm algorithm with explicit exploration and exploitation.",
        invariants: [
            "A source changes only when a tested neighbor has a strictly better objective.",
            "Trial counters reset whenever a source improves and grow otherwise.",
            "The best source is at least as good as every current source.",
        ],
        correctness:
            "Greedy rejection of worse neighbors means each source's objective is non-increasing between scout events, so the colony converges to local minima of the landscape. Scout replacement prevents permanent stagnation, and the best-so-far record is updated after every accepted move, so it is always the minimum visited. Like all swarm heuristics ABC has no general optimality guarantee; its quality comes from the balance of greedy and random moves.",
        complexityRationale:
            "Each cycle performs one neighbor evaluation per employed bee and per onlooker bee, plus a constant amount of work per scout, so the cost is O(cycles × colony size) evaluations. Storing sources and trial counters takes O(colony size) space.",
        uses: [
            "Continuous and integer function optimization",
            "Feature selection and clustering",
            "Job-shop and vehicle routing",
            "Parameter tuning for controllers and machine learning models",
        ],
        references: [
            "Karaboga, An Idea Based on Honey Bee Swarm for Numerical Optimization, Technical Report TR06, Erciyes University, 2005",
            "Karaboga and Basturk, A Powerful and Efficient Algorithm for Numerical Function Optimization: Artificial Bee Colony, Journal of Global Optimization, 2007",
        ],
        workedExample:
            "With five sources on the 30-point landscape, one employed bee at x=11 tests x=12. Because the objective rises there, the source stays and its trial counter becomes 1. An onlooker later chooses the richest source by roulette weight and tests a neighbor. After three failed trials a source is abandoned, and a scout resets it to a random position such as x=23.",
    },
};

export default module;
