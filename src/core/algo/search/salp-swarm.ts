/**
 * salp-swarm.ts - Salp Swarm Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Models a chain of salps searching for food. The leader follows the food
 * source with a coefficient c1 that shrinks over time; each follower averages
 * itself with the salp directly in front of it, so the chain contracts toward
 * the leader. Minimizing
 *
 *     f(x) = (x - 3)² + 0.5   on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · salps)
 *   Space: O(salps) for the chain
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per salp at its current position.
 *   - The food source is GREEN (sorted).
 *   - The salp being updated is YELLOW (comparing).
 *   - A salp that improves the food flashes RED (swapped).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const LOW = 0;
const HIGH = 10;
const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value: Math.round(value * 100) / 100,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function clampInt(value: unknown, fallback: number, low: number, high: number): number {
    const number =
        typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
    return Math.max(low, Math.min(high, number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { salps?: number; iterations?: number; seed?: number } | null) ?? {};
    const salps = clampInt(cfg.salps, 8, 3, 14);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const positions = Array.from({ length: salps }, () => LOW + rnd() * (HIGH - LOW));
    let evaluations = salps;
    let iteration = 0;
    let step = 0;

    const bestIndex = (): number => {
        let best = 0;
        for (let index = 1; index < positions.length; index += 1) {
            if (objective(positions[index] as number) < objective(positions[best] as number)) {
                best = index;
            }
        }
        return best;
    };

    let food = positions[bestIndex()] as number;
    let foodValue = objective(food);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(positions, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            food: Math.round(food * 100) / 100,
            foodObjective: Math.round(foodValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seed ${salps} salps in [${LOW}, ${HIGH}].`, 0, { salps });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Food starts at x = ${food.toFixed(2)} with f = ${foodValue.toFixed(3)}.`,
        1,
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const c1 = 2 * Math.exp(-Math.pow((4 * iteration) / iterations, 2));
        yield frame(
            new Map(),
            `Iteration ${iteration}: c1 = 2·exp(-(4t/T)²) = ${c1.toFixed(3)}.`,
            2,
            { c1 },
        );
        step += 1;

        for (let i = 0; i < salps; i += 1) {
            const before = positions[i] as number;
            let candidate: number;

            if (i === 0) {
                const c2 = rnd();
                const c3 = rnd();
                const span = (HIGH - LOW) * c2 + LOW;
                candidate = c3 < 0.5 ? food + c1 * span : food - c1 * span;
                yield frame(
                    new Map<number, EntityState>([
                        [0, "comparing"],
                        [bestIndex(), "sorted"],
                    ]),
                    `Leader: c2 = ${c2.toFixed(3)}, c3 = ${c3.toFixed(3)}, so it moves ${c3 < 0.5 ? "toward" : "away from"} the food by c1·span.`,
                    3,
                    { c2, c3 },
                );
            } else {
                candidate = (before + (positions[i - 1] as number)) / 2;
                yield frame(
                    new Map<number, EntityState>([[i, "comparing"]]),
                    `Follower ${i} averages ${before.toFixed(2)} with the salp ahead at ${(positions[i - 1] as number).toFixed(2)}.`,
                    4,
                    { salp: i },
                );
            }
            step += 1;

            const clamped = Math.max(LOW, Math.min(HIGH, candidate));
            positions[i] = clamped;
            evaluations += 1;
            yield frame(
                new Map<number, EntityState>([[i, "active"]]),
                `Clamp to [${LOW}, ${HIGH}] and evaluate ${clamped.toFixed(2)}: f = ${objective(clamped).toFixed(3)}.`,
                5,
                { salp: i, candidate: Math.round(clamped * 100) / 100 },
            );
            step += 1;

            const improved = objective(clamped) < foodValue;
            if (improved) {
                food = clamped;
                foodValue = objective(clamped);
            }
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "idle"]]),
                improved
                    ? `Salp ${i} improves the food to x = ${food.toFixed(2)}.`
                    : `Salp ${i} does not beat the food at x = ${food.toFixed(2)}.`,
                5,
                { salp: i, improved },
            );
            step += 1;
        }

        yield frame(
            new Map<number, EntityState>([[bestIndex(), "sorted"]]),
            `Chain updated; food is x = ${food.toFixed(2)}.`,
            2,
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Done after ${evaluations} evaluations: food = ${food.toFixed(2)}, f = ${foodValue.toFixed(3)}.`,
        6,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A salp chain behaves like a single foraging organism. The head senses the food and steers toward it, while every other salp simply follows the one in front. The shrinking c1 makes early moves long and exploratory and late moves short and precise.",
        invariants: [
            "Every salp position stays inside [0, 10] after clamping.",
            "The recorded food objective never increases.",
            "Each follower moves to the midpoint of itself and the salp ahead.",
        ],
        correctness:
            "The food always stores the best position evaluated so far, so at termination it is the best solution the swarm has seen. The leader is biased toward the food with a step that shrinks to zero, which concentrates the chain around the incumbent, while the follower averaging keeps the chain connected and smooths the search.",
        complexityRationale:
            "Each iteration updates n salps with constant work per salp, plus a linear scan for the best index, giving O(iterations · salps). The chain and a few scalars are the only storage, O(salps).",
        uses: [
            "Global optimization of multimodal benchmark functions",
            "Feature selection and parameter tuning",
            "Teaching swarm update rules with a leader-follower structure",
        ],
        references: [
            "Mirjalili, Gandomi, Mirjalili, Sareh, Faris, and Mirjalili, Salp Swarm Algorithm: A bio-inspired optimizer for engineering design problems, Advances in Engineering Software, 2017",
            "Yang, Nature-Inspired Optimization Algorithms, Elsevier, 2014",
        ],
        workedExample:
            "With food at 3, c1 = 0.5, c2 = 0.4, c3 = 0.2 on [0, 10], the leader moves to 3 + 0.5·(10·0.4) = 5. A follower at 7 behind a salp at 5 moves to (7 + 5)/2 = 6.",
    },
    id: "salp-swarm",
    name: "Salp Swarm Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · salps)", space: "O(salps)" },
    defaultInput: { salps: 8, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize salps at random positions in [lo, hi]",
        "food ← position of the best salp",
        "for each iteration: c1 ← 2·exp(-(4·t/T)²)",
        "leader (i = 0): draw c2, c3 and step toward or away from food by c1",
        "follower i > 0: x_i ← (x_i + x_{i-1}) / 2",
        "clamp each position to [lo, hi], evaluate it, and update food whenever a salp improves on it; repeat until the budget is spent",
        "done: return the food position",
    ],
};

export default module;
