/**
 * black-hole-algorithm.ts – Black Hole Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The best candidate is declared a black hole and every other star is pulled
 * toward it. Stars that cross the event horizon disappear and are respawned at
 * random positions, which injects fresh exploration. If a star turns out to be
 * better than the current black hole, the two exchange roles. The horizon
 * radius is proportional to the black hole's fitness share, so a dominant
 * black hole swallows more of the neighborhood.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · stars)
 *   Space: O(stars)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - Stars are YELLOW (comparing), the black hole is GREEN (sorted), and the
 *     star that just moved is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The black hole's objective is nonincreasing.
 *   - Every star remains inside the bounded domain.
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
    const task = (input as { stars?: number; iterations?: number; seed?: number } | null) ?? {};
    const starCount = Math.max(3, Math.min(20, Math.floor(task.stars ?? 10)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 8080);

    let stars = Array.from({ length: starCount }, () => Math.floor(rand() * SIZE));
    let blackHole = stars.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const point of stars) {
            states.set(point, "comparing");
        }
        states.set(blackHole, "sorted");
        if (typeof extra["star"] === "number") {
            states.set(extra["star"] as number, "highlight");
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                best: blackHole,
                bestFitness: objective(blackHole),
                population: [...stars],
                iteration: 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial stars: ${stars.join(", ")}; black hole at ${blackHole}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        for (let i = 0; i < starCount; i += 1) {
            const moved = clamp(stars[i]! + Math.round(rand() * (blackHole - stars[i]!)));
            stars[i] = moved;
            yield emit(`Star ${i} moves toward the black hole and lands at ${moved}.`, 1, {
                iteration: iteration + 1,
                star: moved,
            });
        }
        yield emit(`All stars evaluated in iteration ${iteration + 1}.`, 2, {
            iteration: iteration + 1,
        });

        for (let i = 0; i < starCount; i += 1) {
            if (objective(stars[i]!) < objective(blackHole)) {
                blackHole = stars[i]!;
                yield emit(
                    `Star ${i} beats the black hole and takes its place at ${blackHole}.`,
                    3,
                    {
                        iteration: iteration + 1,
                        star: blackHole,
                    },
                );
            }
        }

        const total =
            stars.reduce((sum, point) => sum + objective(point), 0) + objective(blackHole);
        const horizon = Math.max(1, Math.round((SIZE * objective(blackHole)) / (total + 1e-9)));
        yield emit(`Event horizon radius is ${horizon} at the current fitness ratio.`, 4, {
            iteration: iteration + 1,
            horizon,
        });

        for (let i = 0; i < starCount; i += 1) {
            if (Math.abs(stars[i]! - blackHole) < horizon) {
                stars[i] = Math.floor(rand() * SIZE);
                yield emit(`Star ${i} crossed the horizon and respawns at ${stars[i]}.`, 4, {
                    iteration: iteration + 1,
                    star: stars[i],
                });
            }
        }
    }

    yield emit(
        `Done: black hole ${blackHole} with objective ${objective(blackHole).toFixed(6)}.`,
        5,
        {
            iteration: iterations,
        },
    );
}

const module: AlgorithmModule = {
    id: "black-hole-algorithm",
    name: "Black Hole Algorithm",
    category: "searching",
    complexity: { time: "O(t · stars)", space: "O(stars)" },
    defaultInput: { stars: 10, iterations: 20, seed: 8080 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter stars at random positions and pick the best as the black hole",
        "move every star toward the black hole",
        "evaluate the new star positions",
        "promote a star to black hole when it is better",
        "compute the event horizon radius and respawn stars that fall inside it",
        "done: report the black hole",
    ],
    education: {
        intuition:
            "A black hole pulls everything nearby inward, and anything that crosses its horizon vanishes. In the optimizer the best solution plays the black hole, all other candidates drift toward it, and candidates that get too close are recycled at random. That recycling is the exploration mechanism: without it the whole population would collapse onto one point.",
        invariants: [
            "The black hole is the best position evaluated so far.",
            "Every star is clamped to the integer domain after moving.",
            "The horizon radius is a positive integer.",
        ],
        correctness:
            "A star becomes the black hole only when its objective is strictly lower, so the recorded best is attainable and nonincreasing. Moving and respawning both produce clamped integer positions that are evaluated in later rounds. The loop is finite, so the generator terminates. Global optimality is not guaranteed because the method is a heuristic, but respawning prevents premature collapse.",
        complexityRationale:
            "Each iteration moves, evaluates, and checks every star a constant number of times, so the cost is O(iterations · stars). The star array is the only state, giving O(stars) space.",
        uses: [
            "Continuous numerical optimization",
            "Clustering and data classification",
            "Training neural networks",
            "Benchmarking population-based heuristics",
        ],
        references: [
            "Hatamlou, Black Hole: A New Heuristic Optimization Approach for Data Clustering, Information Sciences, 2013",
            "Sörensen, Metaheuristics: The Metaphor Exposed, International Transactions in Operational Research, 2015",
        ],
        workedExample:
            "With ten stars on the 30-point landscape and the black hole at 20, a star at 4 moves to 4 + round(r · 16). If r is 0.55 it lands at 13, which beats the black hole. The horizon radius is small because 13 has low fitness, so most stars survive and keep drifting toward 13, while any star that lands within one or two positions is respawned elsewhere.",
    },
};

export default module;
