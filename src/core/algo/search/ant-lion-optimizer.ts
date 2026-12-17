/**
 * ant-lion-optimizer.ts – Ant Lion Optimizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ants wander around a set of traps dug by antlions. Each ant picks a trap,
 * performs a bounded random walk around it, and is evaluated. If the ant is
 * better than the antlion that owns the trap, the antlion takes the ant's
 * position: the hunter improves by eating a stronger prey. The best antlion is
 * kept as an elite that also attracts the ants, and the walk radius shrinks
 * every iteration so the search moves from exploration to exploitation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · ants · radius)
 *   Space: O(ants + antlions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - Antlions are YELLOW (comparing), the elite antlion is GREEN (sorted),
 *     and the ant that just moved is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The elite objective is nonincreasing because it is replaced only by a
 *     strictly better position.
 *   - Every position stays inside the bounded domain.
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
            ants?: number;
            antlions?: number;
            iterations?: number;
            seed?: number;
        } | null) ?? {};
    const antCount = Math.max(2, Math.min(12, Math.floor(task.ants ?? 6)));
    const lionCount = Math.max(2, Math.min(12, Math.floor(task.antlions ?? 6)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 991);

    let ants = Array.from({ length: antCount }, () => Math.floor(rand() * SIZE));
    let antlions = Array.from({ length: lionCount }, () => Math.floor(rand() * SIZE));
    let best = antlions.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const lion of antlions) {
            states.set(lion, "comparing");
        }
        states.set(best, "sorted");
        const ant = extra["ant"];
        if (typeof ant === "number") {
            states.set(ant, "highlight");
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
                population: [...ants],
                antlions: [...antlions],
                iteration: 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial ants ${ants.join(", ")} and antlions ${antlions.join(", ")}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        antlions.sort((a, b) => objective(a) - objective(b));
        if (objective(antlions[0]!) < objective(best)) {
            best = antlions[0]!;
        }
        yield emit(
            `Iteration ${iteration + 1}: elite antlion is ${best} with objective ${objective(best).toFixed(3)}.`,
            1,
            { iteration: iteration + 1 },
        );

        for (let i = 0; i < antCount; i += 1) {
            const trapIndex = Math.floor(rand() * lionCount);
            const trap = antlions[trapIndex]!;
            yield emit(`Ant ${i} chooses the trap at ${trap}.`, 2, {
                iteration: iteration + 1,
                ant: ants[i],
                trap,
            });

            const radius = Math.max(1, Math.round((SIZE / 2) * (1 - iteration / iterations)));
            let position = trap;
            for (let walk = 0; walk < radius; walk += 1) {
                position = clamp(position + (rand() < 0.5 ? -1 : 1));
            }
            ants[i] = position;
            yield emit(`The ant random-walks to ${position} (radius ${radius}).`, 3, {
                iteration: iteration + 1,
                ant: position,
                radius,
            });

            if (objective(position) < objective(trap)) {
                antlions[trapIndex] = position;
                yield emit(`The ant at ${position} beats its antlion; the trap moves there.`, 5, {
                    iteration: iteration + 1,
                    ant: position,
                });
            }

            if (objective(position) < objective(best)) {
                best = position;
                yield emit(
                    `New elite antlion at ${best} with objective ${objective(best).toFixed(3)}.`,
                    6,
                    {
                        iteration: iteration + 1,
                        ant: position,
                    },
                );
            }
        }

        yield emit(`Shrink the walk range for the next iteration.`, 4, {
            iteration: iteration + 1,
        });
    }

    yield emit(`Done: elite antlion ${best} with objective ${objective(best).toFixed(6)}.`, 7, {
        iteration: iterations,
    });
}

const module: AlgorithmModule = {
    id: "ant-lion-optimizer",
    name: "Ant Lion Optimizer",
    category: "searching",
    complexity: { time: "O(t · ants · radius)", space: "O(ants + antlions)" },
    defaultInput: { ants: 6, antlions: 6, iterations: 20, seed: 991 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter ants and antlions at random positions",
        "evaluate the antlions and remember the elite",
        "each ant chooses one antlion trap",
        "the ant performs a bounded random walk around the trap",
        "shrink the walk radius as the iterations pass",
        "move the antlion to the ant when the ant is better",
        "update the elite when a new best position appears",
        "done: report the elite antlion",
    ],
    education: {
        intuition:
            "Antlions dig conical pits and wait at the bottom; ants slide in and are eaten. The optimizer turns that picture into a search rule: traps are candidate solutions, ants are probes, and a probe that beats its trap replaces it. The shrinking walk radius mimics the pit walls getting steeper, moving the population from wide exploration to fine local search.",
        invariants: [
            "The elite is the best antlion seen so far, so its objective never increases.",
            "Every ant and antlion remains an integer inside the domain.",
            "The walk radius decreases monotonically with the iteration count.",
        ],
        correctness:
            "Each ant is evaluated at a point that was actually reached by a bounded walk, and an antlion is replaced only when the ant's objective is strictly lower, so the elite's recorded objective is always attainable and nonincreasing. The random walk is a finite process and the iteration count is bounded, so the generator terminates. Global optimality is not guaranteed: the method is a stochastic heuristic, but the shrinking radius gives it the standard explore-then-exploit behavior.",
        complexityRationale:
            "Every iteration performs a sort of the antlions, one walk of length radius per ant, and a constant number of comparisons. The total is O(iterations · ants · radius) time. The ants and antlions arrays need O(ants + antlions) space, and the frames add only the shared bar template.",
        uses: [
            "Continuous engineering design optimization",
            "Feature selection and hyperparameter search",
            "Training neural-network weights without gradients",
            "Benchmarking nature-inspired optimizers",
        ],
        references: [
            "Mirjalili, The Ant Lion Optimizer, Advances in Engineering Software, 2015",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With six ants and six antlions on the 30-point landscape, the elite might start at 22. An ant near the trap at 14 walks to 13, beats the antlion there, and becomes the new trap. Because 13 is the global minimizer, the elite updates to 13 and later walks only refine its neighborhood as the radius shrinks from 15 toward 1.",
    },
};

export default module;
