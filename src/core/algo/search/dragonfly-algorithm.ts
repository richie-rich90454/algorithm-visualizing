/**
 * dragonfly-algorithm.ts – Dragonfly Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A swarm of dragonflies moves by combining five social forces. Separation
 * pushes away from crowded neighbors, alignment copies their average heading,
 * cohesion pulls toward their center, attraction pulls toward the best position
 * (the food), and distraction pushes away from the worst position (the enemy).
 * Each dragonfly accumulates these forces into a step vector, then moves. The
 * weights are fixed in this demo, so the swarm behaves deterministically for a
 * given seed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · population²)
 *   Space: O(population)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - The swarm is YELLOW (comparing), the best position is GREEN (sorted),
 *     and the current food target is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best objective is nonincreasing.
 *   - Neighbor search uses a fixed radius, so the cost is quadratic per round.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;
const RADIUS = 5;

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
    const populationSize = Math.max(3, Math.min(16, Math.floor(task.population ?? 8)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 7331);

    let positions = Array.from({ length: populationSize }, () => Math.floor(rand() * SIZE));
    let steps = Array.from({ length: populationSize }, () => Math.floor(rand() * 3) - 1);
    let best = positions.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let step = 0;

    const worst = (): number => positions.reduce((a, b) => (objective(b) > objective(a) ? b : a));

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const point of positions) {
            states.set(point, "comparing");
        }
        states.set(best, "sorted");
        if (typeof extra["food"] === "number") {
            states.set(extra["food"] as number, "highlight");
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
                population: [...positions],
                steps: [...steps],
                iteration: 0,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial swarm: ${positions.join(", ")}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const food = best;
        const enemy = worst();
        yield emit(`Iteration ${iteration + 1}: food at ${food}, enemy at ${enemy}.`, 3, {
            iteration: iteration + 1,
            food,
            enemy,
        });

        const neighbors = positions.map((point) =>
            positions
                .map((other, index) => ({ other, index }))
                .filter(({ other }) => Math.abs(other - point) <= RADIUS),
        );
        yield emit(`Each dragonfly found its neighbors within radius ${RADIUS}.`, 1, {
            iteration: iteration + 1,
            food,
            enemy,
        });

        const nextPositions = [...positions];
        const nextSteps = [...steps];
        for (let i = 0; i < populationSize; i += 1) {
            const near = neighbors[i]!;
            let separation = 0;
            let alignment = 0;
            let cohesion = 0;
            for (const { other, index } of near) {
                separation += positions[i]! - other;
                alignment += steps[index]!;
                cohesion += other;
            }
            if (near.length > 0) {
                alignment /= near.length;
                cohesion = cohesion / near.length - positions[i]!;
            }
            yield emit(
                `Dragonfly ${i}: separation ${separation}, alignment ${alignment.toFixed(2)}, cohesion ${cohesion.toFixed(2)}.`,
                2,
                { iteration: iteration + 1, food, enemy, dragonfly: i },
            );

            const force =
                0.1 * separation +
                0.1 * alignment +
                0.1 * cohesion +
                1.0 * (food - positions[i]!) +
                1.0 * (positions[i]! - enemy);
            const rawStep = Math.round(0.9 * steps[i]! + rand() * force);
            const nextStep = Math.max(-2, Math.min(2, rawStep));
            nextSteps[i] = nextStep;
            yield emit(`Dragonfly ${i} sets its step to ${nextStep}.`, 4, {
                iteration: iteration + 1,
                food,
                enemy,
                dragonfly: i,
            });

            const moved = clamp(positions[i]! + nextStep);
            nextPositions[i] = moved;
            yield emit(`Dragonfly ${i} moves to ${moved}.`, 5, {
                iteration: iteration + 1,
                food,
                enemy,
                dragonfly: i,
            });

            if (objective(moved) < objective(best)) {
                best = moved;
            }
        }
        positions = nextPositions;
        steps = nextSteps;

        yield emit(
            `Swarm evaluated; best is ${best} with objective ${objective(best).toFixed(3)}.`,
            6,
            {
                iteration: iteration + 1,
                food: best,
                enemy,
            },
        );
    }

    yield emit(`Done: best position ${best} with objective ${objective(best).toFixed(6)}.`, 7, {
        iteration: iterations,
    });
}

const module: AlgorithmModule = {
    id: "dragonfly-algorithm",
    name: "Dragonfly Algorithm",
    category: "searching",
    complexity: { time: "O(t · NP²)", space: "O(NP)" },
    defaultInput: { population: 8, iterations: 20, seed: 7331 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter dragonflies with random positions and steps",
        "find the neighbors of each dragonfly within a radius",
        "compute separation, alignment, and cohesion",
        "identify the best position as food and the worst as enemy",
        "combine the social forces into a new step vector",
        "move each dragonfly and clamp it to the domain",
        "evaluate the swarm and update the best position",
        "done: report the best position found",
    ],
    education: {
        intuition:
            "Dragonflies in a swarm keep some distance, fly in the same direction, and stay near the group, while also being drawn to food and repelled by danger. The algorithm encodes exactly those five tendencies as vectors, adds them with weights, and moves each individual by the result. Balancing the social terms with the food and enemy terms decides whether the swarm explores or converges.",
        invariants: [
            "The recorded best is the minimum objective ever evaluated.",
            "Every position and step remains a bounded integer.",
            "Step vectors are clamped to the interval [-2, 2].",
        ],
        correctness:
            "Every move is evaluated at an integer position inside the domain, and the best is replaced only by a strictly better objective, so the reported answer is attainable and the best sequence is nonincreasing. The swarm update is the standard weighted sum of the five dragonfly behaviors. Termination follows from the finite iteration count. As with all swarm heuristics there is no global-optimality guarantee, but the food attraction concentrates the swarm around deep basins.",
        complexityRationale:
            "Each iteration compares every pair of dragonflies to collect neighbors, which is O(NP²), and then does constant work per individual. Over t iterations that is O(t · NP²). The position and step arrays occupy O(NP) space.",
        uses: [
            "Continuous and discrete engineering optimization",
            "Feature selection",
            "Image thresholding and clustering",
            "Benchmarking swarm-intelligence methods",
        ],
        references: [
            "Mirjalili, Dragonfly Algorithm: A New Meta-Heuristic Optimization Technique for Solving Single-Objective, Discrete, and Multi-Objective Problems, Neural Computing and Applications, 2016",
            "Reynolds, Flocks, Herds and Schools: A Distributed Behavioral Model, SIGGRAPH 1987",
        ],
        workedExample:
            "Suppose the swarm sits at 4, 9, 12, 20, and 26 with food at 13 and enemy at 26. A dragonfly at 20 sees neighbors 12 and 26 inside the radius. Cohesion pulls it toward 19, separation pushes it away from both, food pulls it toward 13, and the enemy pushes it away from 26; the sum rounds to a step of −2, moving it to 18. After several rounds the swarm clusters near 13.",
    },
};

export default module;
