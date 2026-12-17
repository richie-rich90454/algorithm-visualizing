/**
 * sparrow-search.ts – Sparrow Search Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The flock is split into producers and scroungers. Producers have good
 * positions and search widely; scroungers follow them, and the hungriest
 * scroungers are pushed toward the worst region so they do not pile up. A few
 * sparrows act as scouts: when a scout is in danger it either flees from the
 * best position or jumps toward the middle of the flock. The role split is
 * recomputed from the sorted objective values every iteration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · population · log population)
 *   Space: O(population)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - Sparrows are YELLOW (comparing), the best one is GREEN (sorted), and the
 *     sparrow that just moved is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best objective is nonincreasing.
 *   - Producers are the best fifth of the flock.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;

/** Multimodal objective on the integer domain. */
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

function clamp(x: number): number {
    return Math.max(0, Math.min(SIZE - 1, x));
}

function makeBars(states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return Array.from({ length: SIZE }, (_, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(index),
        value: objective(index),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, objective: objective(index) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { population?: number; iterations?: number; seed?: number } | null) ?? {};
    const populationSize = Math.max(5, Math.min(20, Math.floor(task.population ?? 10)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 6161);
    const producerCount = Math.max(1, Math.floor(populationSize * 0.2));

    let population = Array.from({ length: populationSize }, () => Math.floor(rand() * SIZE));
    let best = population.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const point of population) {
            states.set(point, "comparing");
        }
        states.set(best, "sorted");
        if (typeof extra["sparrow"] === "number") {
            states.set(extra["sparrow"] as number, "highlight");
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                best,
                bestFitness: objective(best),
                population: [...population],
                iteration: 0,
                producers: producerCount,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial flock: ${population.join(", ")}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        population.sort((a, b) => objective(a) - objective(b));
        if (objective(population[0]!) < objective(best)) {
            best = population[0]!;
        }
        const worst = population[populationSize - 1]!;
        yield emit(`Iteration ${iteration + 1}: sorted flock; best ${best}, worst ${worst}.`, 1, {
            iteration: iteration + 1,
        });

        for (let i = 0; i < populationSize; i += 1) {
            let position = population[i]!;
            if (i < producerCount) {
                if (rand() < 0.8) {
                    position = Math.round(position * Math.exp(-i / (0.5 * iterations)));
                } else {
                    position = position + Math.round((rand() * 2 - 1) * SIZE);
                }
                position = clamp(position);
                population[i] = position;
                yield emit(`Producer ${i} searches to ${position}.`, 2, {
                    iteration: iteration + 1,
                    sparrow: position,
                });
            } else if (i > populationSize / 2) {
                position = Math.round((rand() * 2 - 1) * Math.exp((worst - position) / (i * i)));
                position = clamp(position);
                population[i] = position;
                yield emit(`Hungry scrounger ${i} is pushed to ${position}.`, 3, {
                    iteration: iteration + 1,
                    sparrow: position,
                });
            } else {
                position = clamp(
                    best + Math.round(Math.abs(position - best) * (rand() < 0.5 ? -1 : 1)),
                );
                population[i] = position;
                yield emit(`Scrounger ${i} follows the best to ${position}.`, 3, {
                    iteration: iteration + 1,
                    sparrow: position,
                });
            }
        }

        const scout = Math.floor(rand() * populationSize);
        let scoutPosition = population[scout]!;
        if (objective(scoutPosition) > objective(best)) {
            scoutPosition = clamp(
                scoutPosition + Math.round((rand() * 2 - 1) * Math.abs(scoutPosition - best)),
            );
        } else {
            scoutPosition = clamp(
                scoutPosition +
                    Math.round(
                        ((scoutPosition - worst) /
                            (objective(scoutPosition) - objective(worst) + 1e-6)) *
                            (rand() * 2 - 1),
                    ),
            );
        }
        population[scout] = scoutPosition;
        yield emit(`Scout ${scout} senses danger and flees to ${scoutPosition}.`, 4, {
            iteration: iteration + 1,
            sparrow: scoutPosition,
        });

        for (const point of population) {
            if (objective(point) < objective(best)) {
                best = point;
            }
        }
        yield emit(
            `Flock evaluated; best is ${best} with objective ${objective(best).toFixed(3)}.`,
            4,
            {
                iteration: iteration + 1,
            },
        );

        yield emit(`Clamp every sparrow to the domain and continue.`, 4, {
            iteration: iteration + 1,
        });
    }

    yield emit(`Done: best sparrow ${best} with objective ${objective(best).toFixed(6)}.`, 5, {
        iteration: iterations,
    });
}

const module: AlgorithmModule = {
    id: "sparrow-search",
    name: "Sparrow Search Algorithm",
    category: "searching",
    complexity: { time: "O(t · NP log NP)", space: "O(NP)" },
    defaultInput: { population: 10, iterations: 20, seed: 6161 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter a flock of sparrows at random positions",
        "evaluate and sort the flock; the best fifth are producers",
        "producers search widely around their positions",
        "scroungers follow the best or are pushed to the worst region",
        "a scout in danger flees or jumps toward the flock center; clamp every sparrow to the domain and update the best position found",
        "done: report the best sparrow",
    ],
    education: {
        intuition:
            "Sparrows divide labor. Producers are well fed and explore; scroungers exploit what the producers find, and the hungriest ones are forced elsewhere to avoid crowding. A scout that notices danger abandons its spot. The algorithm copies that mix of exploration, exploitation, and occasional escape, which helps it leave shallow basins.",
        invariants: [
            "Producers are exactly the best fifth of the sorted flock.",
            "Every position is an integer inside the domain after clamping.",
            "The recorded best objective never increases.",
        ],
        correctness:
            "Each update is clamped to the domain and evaluated, and the best is replaced only by a strictly better sparrow, so the reported answer is attainable and monotone. Sorting determines the roles consistently, and the iteration count is finite, so the generator terminates. The method is heuristic: the escape move can leave a good basin, and there is no global-optimality proof, but the best-so-far record protects the answer.",
        complexityRationale:
            "Each iteration sorts the flock in O(NP log NP) and then does constant work per sparrow for the producer, scrounger, and scout updates. Over t iterations that is O(t · NP log NP). The flock array needs O(NP) space.",
        uses: [
            "Continuous engineering optimization",
            "Feature selection and parameter tuning",
            "Energy and power-system dispatch",
            "Benchmarking swarm heuristics",
        ],
        references: [
            "Xue and Shen, A Novel Swarm Intelligence Optimization Approach: Sparrow Search Algorithm, Systems Science and Control Engineering, 2020",
            "Sörensen, Metaheuristics: The Metaphor Exposed, International Transactions in Operational Research, 2015",
        ],
        workedExample:
            "With ten sparrows sorted from best to worst, the top two are producers. A producer at 8 might shrink toward 7 while a scrounger at 22 copies the best at 13. A hungry scrounger at 27 jumps toward the middle, and a scout at 5 flees to 9. After twenty rounds the flock clusters around the global minimizer at 13.",
    },
};

export default module;
