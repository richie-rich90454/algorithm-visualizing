/**
 * biogeography-based-optimization.ts – Biogeography-Based Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * BBO models a population of habitats. Each habitat has a fitness, and fitness
 * determines two rates: poor habitats have a high immigration rate λ and a low
 * emigration rate μ, while good habitats have the reverse. Every generation,
 * each habitat may immigrate a feature copied from a donor chosen in
 * proportion to μ, then optionally mutate. The best habitat is preserved as
 * an elite. Here each habitat is a single real value:
 *
 *     minimize f(x) = (x - 3)^2 + 0.5   on [0, 10]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations × population) fitness evaluations
 *   Space: O(population) for the habitat values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one habitat's value.
 *   - The donor of a migration is YELLOW (comparing).
 *   - An immigrating habitat is PINK (highlight).
 *   - A mutated habitat flashes RED (swapped).
 *   - The elite is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LOW = 0;
const HIGH = 10;

function objective(x: number): number {
    return (x - 3) * (x - 3) + 0.5;
}

/** A small deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg =
        (input as { generations?: number; population?: number; seed?: number } | null) ?? {};
    const generations = Math.max(1, Math.min(20, Math.floor(cfg.generations ?? 12)));
    const population = Math.max(4, Math.min(8, Math.floor(cfg.population ?? 6)));
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const values = Array.from({ length: population }, () => LOW + rnd() * (HIGH - LOW));
    let evaluations = population;
    let step = 0;

    const clamp = (value: number): number => Math.max(LOW, Math.min(HIGH, value));

    const bestIndex = (): number => {
        let best = 0;
        for (let index = 1; index < values.length; index += 1) {
            if (objective(values[index] as number) < objective(values[best] as number)) {
                best = index;
            }
        }
        return best;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            best: Math.round((values[bestIndex()] as number) * 100) / 100,
            bestObjective: Math.round(objective(values[bestIndex()] as number) * 100) / 100,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), "Habitats seeded with random feature values in [0, 10].", 0, {
        population,
    });
    step += 1;

    for (let generation = 1; generation <= generations; generation += 1) {
        yield frame(new Map(), `Generation ${generation}: evaluate every habitat.`, 1, {
            generation,
        });
        step += 1;

        const order = values
            .map((_, index) => index)
            .sort((a, b) => objective(values[a] as number) - objective(values[b] as number));
        const rank = new Array<number>(population).fill(0);
        order.forEach((habitat, position) => {
            rank[habitat] = population - 1 - position;
        });
        const mu = rank.map((value) => value / (population - 1));
        const totalMu = mu.reduce((sum, value) => sum + value, 0);

        yield frame(
            new Map([[order[0] as number, "sorted"]]),
            `Ranked by fitness – the best habitat is ${(values[order[0] as number] as number).toFixed(2)}.`,
            2,
            {
                generation,
            },
        );
        step += 1;

        const eliteIndex = order[0] as number;
        const eliteValue = values[eliteIndex] as number;

        for (let habitat = 0; habitat < population; habitat += 1) {
            const lambda = 1 - rank[habitat]! / (population - 1);
            if (rnd() >= lambda || totalMu <= 0) {
                continue;
            }
            let pick = rnd() * totalMu;
            let donor = 0;
            for (let index = 0; index < population; index += 1) {
                pick -= mu[index] as number;
                if (pick <= 0) {
                    donor = index;
                    break;
                }
            }
            if (donor === habitat) {
                continue;
            }
            values[habitat] = values[donor] as number;
            yield frame(
                new Map<number, EntityState>([
                    [donor, "comparing"],
                    [habitat, "highlight"],
                ]),
                `Habitat ${habitat} immigrates from donor ${donor} (μ = ${(mu[donor] as number).toFixed(2)}).`,
                3,
                { generation },
            );
            step += 1;
        }

        for (let habitat = 0; habitat < population; habitat += 1) {
            if (rnd() < 0.2) {
                values[habitat] = clamp((values[habitat] as number) + (rnd() * 2 - 1));
                evaluations += 1;
                yield frame(
                    new Map([[habitat, "swapped"]]),
                    `Mutation nudges habitat ${habitat} to ${(values[habitat] as number).toFixed(2)}.`,
                    3,
                    {
                        generation,
                    },
                );
                step += 1;
            }
        }

        values[eliteIndex] = eliteValue;
        yield frame(
            new Map([[eliteIndex, "sorted"]]),
            `Elitism keeps the best habitat at ${eliteValue.toFixed(2)}.`,
            4,
            {
                generation,
            },
        );
        step += 1;
    }

    const best = bestIndex();
    yield frame(
        new Map(
            values.map(
                (_, index) => [index, index === best ? "sorted" : "idle"] as [number, EntityState],
            ),
        ),
        `Done: best x = ${(values[best] as number).toFixed(3)} with f = ${objective(values[best] as number).toFixed(3)}.`,
        5,
        { bestObjective: Math.round(objective(values[best] as number) * 100) / 100 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat each candidate solution as an island with a number of species. A species-rich island (good solution) sends many emigrants and receives few immigrants; a poor island does the opposite. Sharing features this way lets good building blocks spread while poor habitats keep exploring. Mutation adds a little fresh variation, and the best island is protected so progress is never lost.",
        invariants: [
            "The elite habitat's value is unchanged at the end of every generation.",
            "Immigration probability λ decreases as fitness rank increases, and emigration μ increases with it.",
            "The best objective reported never increases.",
        ],
        correctness:
            "BBO is a stochastic metaheuristic, so it has no optimality guarantee on general landscapes. The provable part is elitism: the best habitat is saved before migration and restored afterward, so the population's best objective is non-increasing. On a smooth one-dimensional quadratic, migration pulls the population toward the basin containing the elite while mutation keeps it from collapsing too early.",
        complexityRationale:
            "Each generation evaluates the population once for ranking and performs O(population) migration and mutation work, so the total is O(generations × population). Storing the habitat values and their ranks takes O(population) space.",
        uses: [
            "Continuous engineering design with cheap objective evaluations",
            "Feature selection and parameter tuning",
            "Teaching migration-based metaheuristics",
        ],
        references: [
            "Simon, Biogeography-Based Optimization, IEEE Transactions on Evolutionary Computation, 2008",
            "Ma, An Analysis of the Equilibrium of Migration Models for Biogeography-Based Optimization, Information Sciences, 2010",
        ],
        workedExample:
            "With habitats [8.0, 1.0, 5.0] the best is 1.0. Its emigration rate μ is highest, while the worst habitat 8.0 has λ = 1. The worst habitat copies the donor 1.0, becoming [1.0, 1.0, 5.0]; a mutation then nudges one entry by ±1 before elitism restores the best.",
    },
    id: "biogeography-based-optimization",
    name: "Biogeography-Based Optimization",
    category: "searching",
    complexity: { time: "O(generations × population)", space: "O(population)" },
    defaultInput: { generations: 12, population: 6, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize habitats with random feature values",
        "evaluate the fitness of every habitat",
        "rank habitats: poor ones get high λ, good ones high μ",
        "for each habitat: with probability λ, copy a feature from a donor chosen by μ, or mutate one",
        "keep the best habitat unchanged (elitism)",
        "done: report the best habitat",
    ],
};

export default module;
