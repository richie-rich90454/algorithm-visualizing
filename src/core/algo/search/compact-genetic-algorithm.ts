/**
 * compact-genetic-algorithm.ts – Compact Genetic Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A compact genetic algorithm replaces a whole population with a probability
 * vector, one probability per bit. Each generation samples two candidate bit
 * strings from that vector, compares their fitness, and nudges every
 * probability where the two differ by 1/n toward the winner. Over many
 * generations the vector converges to a corner, and the most probable string
 * is the answer. It needs O(L) memory instead of O(n·L) for a real population.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(generations · L) – two samples and one update per generation
 *   Space: O(L) – the probability vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per bit shows its probability, from 1/n to 1 - 1/n.
 *   - A bar that just moved toward the winner is YELLOW (comparing).
 *   - A converged bar turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The model is a product distribution, so it cannot represent linkage.
 *   - Probabilities are clamped so no bit is ever fixed prematurely.
 *   - Randomness is seeded, so the run replays identically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of bits in the candidate string. */
const LENGTH = 10;
/** Virtual population size, which sets the learning rate 1/n. */
const POPULATION = 10;
/** Hard cap on generations. */
const MAX_GENERATIONS = 150;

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
    probabilities: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return probabilities.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${index}:${value.toFixed(2)}`,
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, probability: value },
    }));
}

/**
 * The Compact Genetic Algorithm generator.
 *
 * @param input Options: seed and generations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seed?: number; generations?: number } | null) ?? {};
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const maxGenerations = Math.max(
        1,
        Math.min(MAX_GENERATIONS, Math.floor(task.generations ?? MAX_GENERATIONS)),
    );
    const rand = makeRng(seed);

    const floor = 1 / POPULATION;
    const ceiling = 1 - floor;
    let probabilities = Array.from({ length: LENGTH }, () => 0.5);
    let step = 0;
    let generation = 0;
    let bestFitness = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(probabilities, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                generation,
                bestFitness,
                floor,
                ceiling,
                probabilities: probabilities.map((p) => Number(p.toFixed(3))),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Every bit starts with probability 0.5.", 0, new Map(), { seed });

    let converged = false;
    for (generation = 1; generation <= maxGenerations; generation += 1) {
        // Sample two candidates from the current product distribution.
        const first = probabilities.map((p) => (rand() < p ? 1 : 0));
        const second = probabilities.map((p) => (rand() < p ? 1 : 0));
        yield emit(`Sample A = ${first.join("")} and B = ${second.join("")}.`, 1, new Map(), {
            first: first.join(""),
            second: second.join(""),
        });

        // Evaluate both on OneMax: the number of ones.
        const fitnessFirst = first.reduce<number>((sum, bit) => sum + bit, 0);
        const fitnessSecond = second.reduce<number>((sum, bit) => sum + bit, 0);
        bestFitness = Math.max(bestFitness, fitnessFirst, fitnessSecond);
        yield emit(`Fitness A = ${fitnessFirst}, B = ${fitnessSecond}.`, 2, new Map(), {
            fitnessFirst,
            fitnessSecond,
        });

        // Keep the better candidate as the winner.
        const winner = fitnessFirst >= fitnessSecond ? first : second;
        const loser = fitnessFirst >= fitnessSecond ? second : first;
        yield emit(
            `Winner is ${winner.join("")} with fitness ${Math.max(fitnessFirst, fitnessSecond)}.`,
            3,
            new Map(),
            { winner: winner.join("") },
        );

        // Move each differing probability toward the winner.
        const moved = new Map<number, EntityState>();
        for (let index = 0; index < LENGTH; index += 1) {
            if (winner[index] === loser[index]) {
                continue;
            }
            probabilities[index] =
                (probabilities[index] ?? 0.5) + (winner[index] === 1 ? floor : -floor);
            moved.set(index, "comparing");
        }

        // Clamp so no bit is fixed before the model has converged.
        const clamped = new Map<number, EntityState>();
        probabilities = probabilities.map((p, index) => {
            const value = Math.max(floor, Math.min(ceiling, p));
            if (value !== p) {
                clamped.set(index, "swapped");
            }
            return value;
        });
        yield emit("Moved the differing probabilities toward the winner.", 4, moved);
        yield emit(
            `Clamped every probability to [${floor.toFixed(2)}, ${ceiling.toFixed(2)}].`,
            4,
            clamped,
        );

        // Stop once every probability sits on a boundary.
        converged = probabilities.every((p) => p <= floor + 1e-12 || p >= ceiling - 1e-12);
        const settled = new Map<number, EntityState>(
            probabilities.map((p, index) => [
                index,
                p >= ceiling - 1e-12 ? "sorted" : p <= floor + 1e-12 ? "unvisited" : "idle",
            ]),
        );
        yield emit(
            converged
                ? "Every probability has converged."
                : "Some probabilities are still in the middle.",
            4,
            settled,
        );
        if (converged) {
            break;
        }
    }

    const bits = probabilities.map((p) => (p >= 0.5 ? 1 : 0));
    const finalStates = new Map<number, EntityState>(
        probabilities.map((p, index) => [index, p >= 0.5 ? "sorted" : "unvisited"]),
    );
    const completed = converged ? generation : generation - 1;
    yield emit(
        `Done after ${completed} generation(s): most probable string ${bits.join("")}.`,
        5,
        finalStates,
        {
            generation: completed,
            converged,
            bits: bits.join(""),
            ones: bits.reduce<number>((sum, bit) => sum + bit, 0),
        },
    );
}

/** The Compact Genetic Algorithm module, registered with the engine. */
const module: AlgorithmModule = {
    id: "compact-genetic-algorithm",
    name: "Compact Genetic Algorithm",
    category: "searching",
    complexity: { time: "O(generations · L)", space: "O(L)" },
    defaultInput: { seed: 12345, generations: MAX_GENERATIONS },
    visualType: "array",
    run,
    pseudocode: [
        "set every probability to 0.5",
        "sample two candidate bit strings",
        "evaluate both fitness values",
        "keep the better one as the winner",
        "move each probability toward the winner by 1/n, clamp to [1/n, 1 - 1/n], and stop when every probability has converged",
        "done: return the most probable bit string",
    ],
    education: {
        intuition:
            "Instead of remembering a population, remember what the population believes: a probability for each bit. Two samples compete, and the loser teaches the model where it was wrong by shifting those probabilities a small step toward the winner. The step 1/n plays the role of a population of size n, so the memory stays tiny.",
        invariants: [
            "Every probability stays inside [1/n, 1-1/n].",
            "A probability changes only where the two samples differ.",
            "The update direction always favors the fitter sample.",
        ],
        correctness:
            "This is a stochastic heuristic, not an exact algorithm. Its model is a product distribution, so the sequence of updates performs stochastic gradient ascent on the expected fitness of that model. On a linear function such as OneMax the unique stable attractor is the optimal corner, and the clamping prevents premature fixation; the final decoded string is the maximum-likelihood string of the learned model.",
        complexityRationale:
            "Each generation samples two strings and scans L bits, so O(L) work, for O(generations·L) total. The only state is the probability vector, O(L) space, which is the point of the compact representation.",
        uses: [
            "Optimization with very tight memory budgets",
            "Model-based evolutionary search on binary encodings",
            "Teaching the difference between a population and a model",
        ],
        references: [
            "Harik, Lobo and Goldberg, The Compact Genetic Algorithm, IEEE Transactions on Evolutionary Computation, 1999",
            "Pelikan, Goldberg and Cantú-Paz, BOA: The Bayesian Optimization Algorithm, GECCO 1999",
        ],
        workedExample:
            "With L = 4 and n = 4, start at p = [0.5, 0.5, 0.5, 0.5]. Suppose A = 1100 (fitness 2) and B = 1010 (fitness 2). A wins the tie, so p becomes [0.75, 0.5, 0.25, 0.5]. Later samples increasingly look like 1 1 0 0, and the vector converges to [1, 1, 0, 0] which decodes to the best string seen.",
    },
};

export default module;
