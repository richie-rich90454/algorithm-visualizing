/**
 * memetic-algorithm.ts – Memetic Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A memetic algorithm is a genetic algorithm whose offspring are not trusted
 * blindly: every child is improved by a short local search before it competes
 * for a place in the population. Recombination and mutation supply global
 * exploration, while hill climbing supplies fast local exploitation. The
 * population therefore mixes coarse jumps with polished local optima.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations · population · localSteps)
 *   Space: O(population)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - The current population is YELLOW (comparing), the best point is GREEN
 *     (sorted), and the newest child is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Elitist replacement keeps the best objective nonincreasing.
 *   - Local search never worsens a child, because it moves only to a better
 *     neighbor.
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
        (input as {
            population?: number;
            generations?: number;
            localSteps?: number;
            seed?: number;
        } | null) ?? {};
    const populationSize = Math.max(4, Math.min(16, Math.floor(task.population ?? 8)));
    const generations = Math.max(1, Math.min(30, Math.floor(task.generations ?? 12)));
    const localSteps = Math.max(0, Math.min(6, Math.floor(task.localSteps ?? 3)));
    const rand = makeRng(task.seed ?? 2024);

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
                generation: 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial population: ${population.join(", ")}.`, 0);

    const tournament = (): number => {
        const a = population[Math.floor(rand() * populationSize)]!;
        const b = population[Math.floor(rand() * populationSize)]!;
        return objective(a) <= objective(b) ? a : b;
    };

    for (let generation = 0; generation < generations; generation += 1) {
        population.sort((a, b) => objective(a) - objective(b));
        yield emit(
            `Generation ${generation + 1}: best is ${population[0]} with objective ${objective(population[0]!).toFixed(3)}.`,
            1,
            { generation: generation + 1 },
        );

        const parentA = tournament();
        const parentB = tournament();
        yield emit(`Tournament picked parents ${parentA} and ${parentB}.`, 2, {
            generation: generation + 1,
        });

        let child = rand() < 0.5 ? parentA : parentB;
        yield emit(`Recombination produced child ${child}.`, 3, {
            generation: generation + 1,
            child,
        });

        if (rand() < 0.4) {
            child = clamp(child + (rand() < 0.5 ? -1 : 1));
            yield emit(`Mutation moved the child to ${child}.`, 4, {
                generation: generation + 1,
                child,
            });
        }

        for (let move = 0; move < localSteps; move += 1) {
            let improved = child;
            for (const neighbor of [child - 1, child + 1]) {
                if (neighbor >= 0 && neighbor < SIZE && objective(neighbor) < objective(improved)) {
                    improved = neighbor;
                }
            }
            if (improved === child) {
                break;
            }
            child = improved;
            yield emit(`Local search improved the child to ${child}.`, 4, {
                generation: generation + 1,
                child,
                move: move + 1,
            });
        }

        const worstIndex = populationSize - 1;
        if (objective(child) < objective(population[worstIndex]!)) {
            population[worstIndex] = child;
        }
        if (objective(child) < objective(best)) {
            best = child;
        }
        yield emit(`Replacement: child ${child} joins the population; best is ${best}.`, 4, {
            generation: generation + 1,
            child,
        });
    }

    yield emit(`Done: best point ${best} with objective ${objective(best).toFixed(6)}.`, 5, {
        generation: generations,
    });
}

const module: AlgorithmModule = {
    id: "memetic-algorithm",
    name: "Memetic Algorithm",
    category: "searching",
    complexity: { time: "O(g · NP · localSteps)", space: "O(NP)" },
    defaultInput: { population: 8, generations: 12, localSteps: 3, seed: 2024 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize a random population of candidate points",
        "evaluate every candidate and sort by objective",
        "select two parents by tournament",
        "recombine the parents into one child",
        "mutate the child, hill-climb it, and replace the worst candidate when it is better",
        "done: report the best point found",
    ],
    education: {
        intuition:
            "A genetic algorithm explores by mixing good solutions, but a mixed child is often only half-polished. A memetic algorithm adds a cheap local optimizer after each variation step, so every child reaches the bottom of its nearby basin before it is judged. That combination behaves like a population of cooperating hill climbers and usually needs fewer generations than a plain genetic algorithm.",
        invariants: [
            "The recorded best is the best objective ever seen, so it never worsens.",
            "Local search replaces a child only with a strictly better neighbor.",
            "Every candidate remains an integer inside the domain.",
        ],
        correctness:
            "Replacement is elitist in the sense that the worst slot is overwritten only when the child is strictly better, and the global best is updated only on a strict improvement, so the reported answer is always a point that was actually evaluated. Hill climbing terminates because the objective strictly decreases on the finite domain at every accepted move. The method is a heuristic, so global optimality is not guaranteed, but on the default multimodal landscape the population concentrates near the deepest basin.",
        complexityRationale:
            "Each generation performs a sort of the population, two tournaments, one recombination, one mutation, and at most localSteps hill-climbing moves, each scanning two neighbors. The total is O(generations · population · localSteps) with constant work per move. Storing the population and the current child costs O(population) space.",
        uses: [
            "Tuning continuous and discrete engineering designs",
            "Feature selection with a wrapper objective",
            "Scheduling and routing with local improvement operators",
            "Training small neural networks when gradients are unavailable",
        ],
        references: [
            "Moscato, On Evolution, Search, Optimization, Genetic Algorithms and Martial Arts: Towards Memetic Algorithms, Caltech Technical Report, 1989",
            "Neri, Cotta, and Moscato, Handbook of Memetic Algorithms, Springer, 2012",
            "Goldberg, Genetic Algorithms in Search, Optimization, and Machine Learning, Addison-Wesley, 1989",
        ],
        workedExample:
            "Starting from eight random points, tournament selection might pick 18 and 7. Recombination keeps 18, mutation nudges it to 19, and hill climbing walks 19 → 18 → 17 while the objective keeps falling. If 17 beats the worst member of the population it replaces it. Over twelve generations the best point drifts toward the global minimizer at 13.",
    },
};

export default module;
