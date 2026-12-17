/**
 * bacterial-foraging.ts – Bacterial Foraging Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bacterial foraging optimization imitates how a colony of E. coli searches
 * for food. Each bacterium alternates two behaviors. During a *run* it keeps
 * moving in the same direction while the nutrient value improves; when it gets
 * worse it *tumbles*, choosing a new direction. After a fixed number of
 * chemotactic steps the healthiest half of the colony reproduces, each survivor
 * splitting into two, and the rest die. Finally an elimination-dispersal event
 * teleports a few bacteria to random positions, which prevents stagnation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds · reproductions · chemotaxis · bacteria · swim)
 *   Space: O(bacteria) for positions and health values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective value at every integer position.
 *   - Occupied positions are BLUE (visited), the moving bacterium YELLOW
 *     (comparing), and the best position GREEN (sorted).
 *   - Bacteria moved by elimination-dispersal are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The chemotactic step is greedy, so a bacterium's cost never worsens
 *     during a run.
 *   - Reproduction preserves the best half exactly, so the colony's average
 *     health is non-increasing between dispersals.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;
const BACTERIA = 8;
const SWIM = 3;
const STEP = 0.8;

/** Multimodal objective with several local minima. */
function objective(x: number): number {
    return (x - 9) * (x - 9) + 7 * Math.sin(x * 0.7) + 0.1 * x;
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
        metadata: { index, fitness: objective(index) },
    }));
}

/**
 * The Bacterial Foraging generator.
 *
 * @param input `{ rounds, reproductions, chemotaxis, dispersal }` tuning.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            rounds?: number;
            reproductions?: number;
            chemotaxis?: number;
            dispersal?: number;
        } | null) ?? {};
    const rounds = Math.max(1, Math.min(3, Math.floor(task.rounds ?? 1)));
    const reproductions = Math.max(1, Math.min(4, Math.floor(task.reproductions ?? 2)));
    const chemotaxis = Math.max(1, Math.min(8, Math.floor(task.chemotaxis ?? 4)));
    const dispersal = Math.max(0, Math.min(0.5, task.dispersal ?? 0.2));
    const rand = makeRng(24681357);

    const positions = Array.from({ length: BACTERIA }, () => rand() * (SIZE - 1));
    let bestPosition = positions[0] as number;
    let bestValue = objective(bestPosition);
    for (const position of positions) {
        const value = objective(position);
        if (value < bestValue) {
            bestValue = value;
            bestPosition = position;
        }
    }
    let step = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { best: bestValue, bestPosition, ...meta },
        };
        step += 1;
        return frame;
    };

    const occupancy = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const position of positions) {
            states.set(Math.round(position), "visited");
        }
        states.set(Math.round(bestPosition), "sorted");
        for (const [index, state] of extra) {
            states.set(index, state);
        }
        return states;
    };

    yield emit(
        occupancy(),
        `Scatter ${BACTERIA} bacteria; best cost is ${bestValue.toFixed(3)}.`,
        0,
    );

    for (let round = 0; round < rounds; round += 1) {
        yield emit(occupancy(), `Elimination-dispersal round ${round + 1}.`, 1);

        for (let reproduction = 0; reproduction < reproductions; reproduction += 1) {
            yield emit(occupancy(), `Reproduction round ${reproduction + 1}: grow the colony.`, 2);
            const health = new Array<number>(BACTERIA).fill(0);

            for (let chemo = 0; chemo < chemotaxis; chemo += 1) {
                yield emit(
                    occupancy(),
                    `Chemotaxis step ${chemo + 1}: each bacterium runs or tumbles.`,
                    3,
                );

                for (let index = 0; index < BACTERIA; index += 1) {
                    let position = positions[index] as number;
                    let cost = objective(position);
                    for (let swim = 0; swim < SWIM; swim += 1) {
                        const direction = rand() < 0.5 ? -1 : 1;
                        const candidate = Math.max(
                            0,
                            Math.min(SIZE - 1, position + direction * STEP),
                        );
                        const candidateCost = objective(candidate);
                        if (candidateCost < cost) {
                            position = candidate;
                            cost = candidateCost;
                        } else {
                            break;
                        }
                    }
                    positions[index] = position;
                    health[index] = (health[index] as number) + cost;

                    if (cost < bestValue) {
                        bestValue = cost;
                        bestPosition = position;
                    }
                    yield emit(
                        occupancy(
                            new Map<number, EntityState>([[Math.round(position), "comparing"]]),
                        ),
                        `Bacterium ${index} settles at ${position.toFixed(2)} with cost ${cost.toFixed(3)}.`,
                        4,
                        { bacterium: index, cost },
                    );
                }
            }

            // Reproduction: the healthiest half splits, the rest die.
            const order = Array.from({ length: BACTERIA }, (_, index) => index).sort(
                (a, b) => (health[a] as number) - (health[b] as number),
            );
            const survivors = order.slice(0, BACTERIA / 2);
            const survivorPositions = survivors.map((survivor) => positions[survivor] as number);
            for (let index = 0; index < BACTERIA; index += 1) {
                positions[index] = survivorPositions[index % survivorPositions.length] as number;
            }
            const reproStates = new Map<number, EntityState>();
            for (const position of survivorPositions) {
                reproStates.set(Math.round(position), "swapped");
            }
            yield emit(
                occupancy(reproStates),
                `Reproduction: the ${BACTERIA / 2} healthiest bacteria each split in two.`,
                5,
            );
        }

        // Elimination-dispersal: teleport some bacteria.
        const dispersed = new Map<number, EntityState>();
        for (let index = 0; index < BACTERIA; index += 1) {
            if (rand() < dispersal) {
                positions[index] = rand() * (SIZE - 1);
                dispersed.set(Math.round(positions[index] as number), "highlight");
            }
        }
        yield emit(
            occupancy(dispersed),
            dispersed.size > 0
                ? `Elimination-dispersal: ${dispersed.size} bacteria moved at random.`
                : "Elimination-dispersal: no bacterium moved this round.",
            6,
        );
    }

    yield emit(
        occupancy(),
        `Done: best cost ${bestValue.toFixed(3)} at position ${bestPosition.toFixed(2)}.`,
        7,
        {
            final: true,
        },
    );
}

/** The Bacterial Foraging module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bacterial-foraging",
    name: "Bacterial Foraging Optimization",
    category: "searching",
    complexity: {
        time: "O(rounds · reproductions · chemotaxis · bacteria · swim)",
        space: "O(bacteria)",
    },
    defaultInput: { rounds: 1, reproductions: 2, chemotaxis: 4, dispersal: 0.2 },
    visualType: "array",
    run,
    pseudocode: [
        "place S bacteria at random positions and set best",
        "for each elimination-dispersal round:",
        "  for each reproduction round:",
        "    for each chemotaxis step:",
        "      move each bacterium: run while the cost improves, else tumble",
        "    reproduction: keep the healthiest half, each split in two",
        "  elimination-dispersal: with probability p, move a bacterium at random",
        "done: report the best position and cost",
    ],
    education: {
        intuition:
            "A bacterium cannot see the whole landscape; it only feels whether the nutrient is getting better. So it keeps going while things improve and changes direction when they do not. The colony combines many such walks, keeps the bacteria that accumulated the best health, and occasionally teleports one to a random spot to keep exploring.",
        invariants: [
            "Every bacterium stays inside [0, SIZE-1].",
            "A run only moves a bacterium when the objective strictly improves.",
            "The recorded best cost is the minimum over every position evaluated so far.",
        ],
        correctness:
            "Each move is clamped to the domain and accepted only if the objective decreases, so a bacterium's cost is non-increasing within a run. Reproduction copies existing positions, which preserves feasibility, and dispersal assigns fresh positions inside the domain. Since the best tracker is updated at every accepted move and never reset, the final report is a real objective value attained by some bacterium and is no worse than the initial best. The method is a heuristic and gives no optimality guarantee.",
        complexityRationale:
            "Each chemotactic step performs at most swim objective evaluations per bacterium, and all loops multiply, so the total number of evaluations is rounds · reproductions · chemotaxis · bacteria · swim. Storing the positions and health of the colony costs O(bacteria) space.",
        uses: [
            "Continuous multimodal optimization",
            "Parameter tuning for engineering models",
            "Robot swarm search and distributed sensing",
            "Teaching chemotaxis-inspired metaheuristics",
        ],
        references: [
            "Passino, Biomimicry of Bacterial Foraging for Distributed Optimization and Control, IEEE Control Systems Magazine, 2002",
            "Liu and Passino, Biomimicry of Social Foraging Bacteria for Distributed Optimization, Journal of Optimization Theory and Applications, 2002",
        ],
        workedExample:
            "On the 30-point bar landscape a bacterium near a local dip keeps running uphill until the cost stops improving, then tumbles. After two reproduction rounds the colony clusters around the two healthiest basins, and a dispersal event drops one bacterium far away, where it may discover a deeper basin.",
    },
};

export default module;
