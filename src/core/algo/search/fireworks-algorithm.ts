/**
 * fireworks-algorithm.ts – Fireworks Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each firework explodes into a cloud of sparks. Good fireworks get many
 * sparks but a small explosion amplitude, so they refine their neighborhood;
 * poor fireworks get few sparks but a wide amplitude, so they explore far
 * away. After all explosions the best firework and the best spark are kept
 * and the remaining slots are filled by random selection from the whole pool.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · (fireworks + sparks))
 *   Space: O(fireworks + sparks)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - Fireworks are YELLOW (comparing), the best position is GREEN (sorted),
 *     and the spark just generated is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best objective is nonincreasing.
 *   - Amplitudes shrink with fitness and spark counts grow with fitness.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame, MetaValue } from "@/types";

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
            fireworks?: number;
            sparks?: number;
            iterations?: number;
            seed?: number;
        } | null) ?? {};
    const fireworkCount = Math.max(2, Math.min(8, Math.floor(task.fireworks ?? 4)));
    const totalSparks = Math.max(4, Math.min(24, Math.floor(task.sparks ?? 12)));
    const iterations = Math.max(1, Math.min(20, Math.floor(task.iterations ?? 10)));
    const rand = makeRng(task.seed ?? 5150);

    let fireworks = Array.from({ length: fireworkCount }, () => Math.floor(rand() * SIZE));
    let best = fireworks.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const point of fireworks) {
            states.set(point, "comparing");
        }
        states.set(best, "sorted");
        if (typeof extra["spark"] === "number") {
            states.set(extra["spark"] as number, "highlight");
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
                population: [...fireworks],
                iteration: 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial fireworks: ${fireworks.join(", ")}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const values = fireworks.map(objective);
        const maximum = Math.max(...values);
        const minimum = Math.min(...values);
        const sumHigh = values.reduce((sum, value) => sum + (maximum - value), 0) + 1e-9;
        const sumLow = values.reduce((sum, value) => sum + (value - minimum), 0) + 1e-9;

        const amplitudes = fireworks.map(
            (_, index) =>
                Math.round(((values[index]! - minimum + 1e-9) / sumLow) * (SIZE / 2)) + 1,
        );
        yield emit(`Explosion amplitudes: ${amplitudes.join(", ")}.`, 1, {
            iteration: iteration + 1,
            amplitudes,
        });

        const counts = fireworks.map(
            (_, index) =>
                Math.round(((maximum - values[index]! + 1e-9) / sumHigh) * totalSparks) + 1,
        );
        yield emit(`Spark counts: ${counts.join(", ")}.`, 1, {
            iteration: iteration + 1,
            counts,
        });

        const sparks: number[] = [];
        for (let i = 0; i < fireworkCount; i += 1) {
            for (let s = 0; s < counts[i]!; s += 1) {
                const spark = clamp(fireworks[i]! + Math.round((rand() * 2 - 1) * amplitudes[i]!));
                sparks.push(spark);
                yield emit(`Firework ${i} throws a spark to ${spark}.`, 2, {
                    iteration: iteration + 1,
                    spark,
                });
            }
        }
        yield emit(`${sparks.length} sparks evaluated against the landscape.`, 3, {
            iteration: iteration + 1,
        });

        let bestFirework = fireworks.reduce((a, b) => (objective(b) < objective(a) ? b : a));
        let bestSpark =
            sparks.length > 0
                ? sparks.reduce((a, b) => (objective(b) < objective(a) ? b : a))
                : bestFirework;
        for (const point of [...fireworks, ...sparks]) {
            if (objective(point) < objective(best)) {
                best = point;
            }
        }
        yield emit(
            `Best firework ${bestFirework}, best spark ${bestSpark}, overall best ${best}.`,
            4,
            { iteration: iteration + 1 },
        );

        const pool = [...fireworks, ...sparks];
        const nextGeneration = [bestFirework, bestSpark];
        while (nextGeneration.length < fireworkCount) {
            nextGeneration.push(pool[Math.floor(rand() * pool.length)]!);
        }
        fireworks = nextGeneration;
        yield emit(`Next generation of fireworks: ${fireworks.join(", ")}.`, 4, {
            iteration: iteration + 1,
        });
    }

    yield emit(`Done: best position ${best} with objective ${objective(best).toFixed(6)}.`, 5, {
        iteration: iterations,
    });
}

const module: AlgorithmModule = {
    id: "fireworks-algorithm",
    name: "Fireworks Algorithm",
    category: "searching",
    complexity: { time: "O(t · (F + S))", space: "O(F + S)" },
    defaultInput: { fireworks: 4, sparks: 12, iterations: 10, seed: 5150 },
    visualType: "array",
    run,
    pseudocode: [
        "place the initial fireworks at random positions",
        "give good fireworks a small amplitude and more sparks, poor ones a large amplitude and fewer",
        "explode every firework into its sparks",
        "evaluate all sparks",
        "keep the best firework and the best spark, then fill the rest of the next generation randomly",
        "done: report the best position seen",
    ],
    education: {
        intuition:
            "A firework's explosion should match how promising it is. A strong firework is worth many careful sparks close by, while a weak one should make a few bold jumps. Allocating sparks and amplitudes by fitness does exactly that, and the random refill keeps diversity so a single lucky explosion cannot take over the population.",
        invariants: [
            "The best objective is the minimum over every firework and spark evaluated.",
            "Amplitudes decrease as fitness improves and spark counts increase.",
            "Every generated position is an integer inside the domain.",
        ],
        correctness:
            "The best is updated only when an evaluated point has a strictly lower objective, so it is always attainable and monotone. The amplitude and count formulas are normalized by the fitness spread, so they stay finite and positive even when all fireworks tie. The iteration count is finite and each explosion is finite, so the generator terminates. The method is heuristic and offers no global-optimality guarantee.",
        complexityRationale:
            "Each iteration generates S sparks, evaluates F + S points, and selects F new fireworks, all in linear time. Over t iterations the cost is O(t · (F + S)). The spark pool and the firework array are the only storage, so space is O(F + S).",
        uses: [
            "Continuous function optimization",
            "Digital filter design",
            "Training neural networks",
            "Solving constrained engineering problems",
        ],
        references: [
            "Tan and Zhu, Fireworks Algorithm for Optimization, International Conference on Swarm Intelligence, 2010",
            "Sörensen, Metaheuristics: The Metaphor Exposed, International Transactions in Operational Research, 2015",
        ],
        workedExample:
            "With four fireworks at 4, 12, 20, and 27, the one at 12 is best, so it gets the largest spark count and the smallest amplitude: its sparks land at 11, 12, and 14. The firework at 27 gets one spark but an amplitude near 15, so it might land at 13 by luck. The best spark and best firework seed the next generation, and ten rounds concentrate the pool near 13.",
    },
};

export default module;
