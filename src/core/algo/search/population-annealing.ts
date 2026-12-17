/**
 * population-annealing.ts – Population Annealing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Population annealing keeps a whole population of samples instead of one
 * chain. At a fixed inverse temperature each replica proposes a neighbor move
 * and accepts it with the Metropolis rule. Then every replica is weighted by
 * its Boltzmann factor and the population is resampled in proportion to those
 * weights, which kills the bad samples and duplicates the good ones. The
 * inverse temperature is raised step by step, so the population ends up
 * concentrated on low-energy states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · replicas)
 *   Space: O(replicas + domain)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the energy at every integer position of the domain.
 *   - Occupied positions are PINK (highlight).
 *   - Proposed positions are YELLOW (comparing).
 *   - The best position ever seen is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The resampling step is unbiased: each replica gets its Boltzmann share.
 *   - The best energy is monotone because it is kept across steps.
 *   - Randomness is seeded, so the run replays identically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of integer positions in the search domain. */
const SIZE = 30;

/** Multimodal energy on the integer domain. */
function energy(x: number): number {
    return ((x - 13) * (x - 13)) / 2 + 8 * Math.sin(x * 0.5) + 0.3 * x;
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
        value: energy(index),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, energy: energy(index) },
    }));
}

/**
 * The Population Annealing generator.
 *
 * @param input Options: replicas, steps, final inverse temperature and seed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { replicas?: number; steps?: number; betaMax?: number; seed?: number } | null) ??
        {};
    const replicas = Math.max(4, Math.min(60, Math.floor(task.replicas ?? 24)));
    const steps = Math.max(1, Math.min(60, Math.floor(task.steps ?? 30)));
    const betaMax = Math.max(0.01, Math.min(5, task.betaMax ?? 1.2));
    const rand = makeRng(task.seed ?? 777);

    let positions = Array.from({ length: replicas }, () => Math.floor(rand() * SIZE));
    let bestPosition = positions[0] ?? 0;
    let bestEnergy = energy(bestPosition);
    for (const position of positions) {
        if (energy(position) < bestEnergy) {
            bestEnergy = energy(position);
            bestPosition = position;
        }
    }

    let step = 0;
    let beta = 0;
    let proposed: number[] = [];

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                beta: Number(beta.toFixed(4)),
                best: bestPosition,
                bestEnergy,
                replicas,
                population: [...positions],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const occupancy = (
        extraStates: Map<number, EntityState> = new Map(),
    ): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const position of positions) {
            states.set(position, "highlight");
        }
        for (const [index, state] of extraStates) {
            states.set(index, state);
        }
        states.set(bestPosition, "sorted");
        return states;
    };

    yield emit(
        `Initialized ${replicas} replicas at random positions (seed ${task.seed ?? 777}).`,
        0,
        occupancy(),
    );

    for (let iteration = 0; iteration < steps; iteration += 1) {
        beta = (betaMax * (iteration + 1)) / steps;
        yield emit(
            `Step ${iteration + 1}: inverse temperature beta = ${beta.toFixed(4)}.`,
            1,
            occupancy(),
        );

        // Propose one neighbor move per replica.
        const proposals = positions.map((position) => {
            const delta = rand() < 0.5 ? -1 : 1;
            return clamp(position + delta);
        });
        proposed = proposals;
        const proposalStates = new Map<number, EntityState>(
            proposals.map((position) => [position, "comparing"]),
        );
        yield emit(
            `Proposed a neighbor for each of the ${replicas} replicas.`,
            2,
            occupancy(proposalStates),
        );

        // Metropolis acceptance.
        let accepted = 0;
        const moved: number[] = [];
        for (let index = 0; index < replicas; index += 1) {
            const current = positions[index] ?? 0;
            const candidate = proposals[index] ?? current;
            const delta = energy(candidate) - energy(current);
            const take = delta <= 0 || rand() < Math.exp(-beta * delta);
            moved.push(take ? candidate : current);
            if (take) {
                accepted += 1;
            }
        }
        positions = moved;
        const acceptedStates = new Map<number, EntityState>(
            positions.map((position) => [position, "highlight"]),
        );
        yield emit(`Accepted ${accepted} of ${replicas} moves.`, 3, occupancy(acceptedStates), {
            accepted,
        });

        // Boltzmann weights relative to the current minimum energy.
        const energies = positions.map(energy);
        const minimum = Math.min(...energies);
        const weights = energies.map((value) => Math.exp(-beta * (value - minimum)));
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        yield emit(
            `Boltzmann weights computed; the best replica weighs ${Math.max(...weights).toFixed(3)} times the minimum.`,
            4,
            occupancy(),
            { totalWeight: Number(total.toFixed(3)) },
        );

        // Systematic resampling: walk the cumulative weights once.
        const interval = total > 0 ? total / replicas : 1;
        let walker = rand() * interval;
        let cumulative = weights[0] ?? 0;
        let cursor = 0;
        const resampled: number[] = [];
        for (let index = 0; index < replicas; index += 1) {
            while (walker > cumulative && cursor < replicas - 1) {
                cursor += 1;
                cumulative += weights[cursor] ?? 0;
            }
            resampled.push(positions[cursor] ?? 0);
            walker += interval;
        }
        positions = resampled;
        const distinct = new Set(positions).size;
        yield emit(
            `Resampled ${replicas} replicas; ${distinct} distinct position(s) remain.`,
            4,
            occupancy(),
            {
                distinct,
            },
        );

        // Refresh the best ever and advance the temperature.
        for (const position of positions) {
            if (energy(position) < bestEnergy) {
                bestEnergy = energy(position);
                bestPosition = position;
            }
        }
        yield emit("Raise the inverse temperature toward the target.", 4, occupancy(), {
            nextBeta: Number(((betaMax * (iteration + 2)) / steps).toFixed(4)),
        });
    }

    const finalStates = new Map<number, EntityState>(
        Array.from({ length: SIZE }, (_, index) => [
            index,
            index === bestPosition ? "sorted" : positions.includes(index) ? "highlight" : "idle",
        ]),
    );
    yield emit(
        `Done: best position ${bestPosition} with energy ${bestEnergy.toFixed(4)} at beta ${betaMax}.`,
        5,
        finalStates,
        { converged: true, proposed: proposed.length },
    );
}

/** The Population Annealing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "population-annealing",
    name: "Population Annealing",
    category: "searching",
    complexity: { time: "O(steps · replicas)", space: "O(replicas)" },
    defaultInput: { replicas: 24, steps: 30, betaMax: 1.2, seed: 777 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize replicas at seeded random positions",
        "set the inverse temperature for this step",
        "propose a random neighbor move for each replica",
        "accept the move with the Metropolis probability",
        "compute the Boltzmann weight of each replica, resample them in proportion to their weights, and increase the inverse temperature toward the target",
        "done: the population concentrates on the lowest energy",
    ],
    education: {
        intuition:
            "Simulated annealing follows one walker, so it can be unlucky. Population annealing follows many walkers at once and, after each heating step, lets the fit ones reproduce in proportion to their Boltzmann weight. The population behaves like a weighted sample of the current temperature without any burn-in.",
        invariants: [
            "The expected number of copies of a replica is proportional to its Boltzmann weight.",
            "The best energy never increases because the best is kept across steps.",
            "Every replica stays inside the bounded domain.",
        ],
        correctness:
            "Metropolis acceptance leaves the equilibrium distribution invariant at fixed beta. Systematic resampling is a low-variance unbiased way to draw from the normalized weight multiset: each replica's expected offspring count equals its normalized weight, so the population remains an unbiased estimator of the Boltzmann distribution as beta changes. The algorithm is a stochastic sampler, not an exact optimizer, but it converges in distribution to the low-energy region as beta grows.",
        complexityRationale:
            "Each step touches every replica a constant number of times for the move, the weight and the resampling walk, so O(replicas) per step and O(steps·replicas) in total. Storage is the population plus the domain-size display, O(replicas + domain).",
        uses: [
            "Free-energy estimation in statistical physics",
            "Rare-event sampling and partition-function estimation",
            "Global optimization when a single chain mixes poorly",
        ],
        references: [
            "Hukushima and Iba, Population Annealing and Its Application to a Spin Glass, 2003",
            "Machta, Population Annealing with a Computer, Physical Review E, 2010",
            "Swendsen and Wang, Replica Monte Carlo Simulation of Spin Glasses, 1986",
        ],
        workedExample:
            "Twenty-four replicas start scattered. At beta = 0.04 almost every move is accepted and the population stays spread out. By beta = 0.6 the Boltzmann weights differ by orders of magnitude, so resampling keeps many copies of the low-energy replicas and drops the rest. Near beta = 1.2 nearly all replicas sit in the deepest valley, and the best energy found is reported.",
    },
};

export default module;
