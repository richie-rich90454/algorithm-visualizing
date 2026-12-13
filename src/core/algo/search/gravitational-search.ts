/**
 * gravitational-search.ts - Gravitational Search Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * GSA treats each candidate solution as a particle with a mass proportional
 * to its fitness. Heavier (better) particles pull lighter ones toward them,
 * the gravitational constant decays over time, and every particle updates its
 * velocity from the sum of the forces acting on it:
 *
 *     a_i = Σ_{j≠i} G · M_j · (x_j - x_i) / (|x_j - x_i|² + ε)
 *     v_i ← rand · v_i + a_i
 *     x_i ← clamp(x_i + v_i)
 *
 * Here each particle is a one-dimensional position minimizing
 *
 *     f(x) = (x - 3)² + 0.5   on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · agents²) for the pairwise force sums
 *   Space: O(agents) for positions, velocities, and masses
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per particle, at its current position.
 *   - The particle being accelerated is YELLOW (comparing).
 *   - The heaviest particle attracting it is PINK (highlight).
 *   - A particle that improved flashes RED (swapped); the best is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

/** A tiny deterministic linear congruential generator. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function clampInt(value: unknown, fallback: number, low: number, high: number): number {
    const number = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
    return Math.max(low, Math.min(high, number));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { agents?: number; iterations?: number; seed?: number } | null) ?? {};
    const agents = clampInt(cfg.agents, 6, 4, 12);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const low = 0;
    const high = 10;
    const epsilon = 0.01;
    const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

    const positions = Array.from({ length: agents }, () => low + rnd() * (high - low));
    const velocities = new Array<number>(agents).fill(0);

    let iteration = 0;
    let evaluations = agents;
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

    let bestPosition = positions[bestIndex()] as number;
    let bestValue = objective(bestPosition);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(positions, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            best: Math.round(bestPosition * 100) / 100,
            bestObjective: Math.round(bestValue * 1000) / 1000,
            iteration,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), `Seeded ${agents} particles in [0, 10] with zero velocity.`, 0, {
        agents,
    });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[bestIndex(), "sorted"]]),
        `Evaluated every particle; the best starts at f = ${bestValue.toFixed(3)}.`,        1,
        { bestIndex: bestIndex() },
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const values = positions.map(objective);
        let worstValue = values[0] as number;
        let currentBest = values[0] as number;
        for (const value of values) {
            currentBest = Math.min(currentBest, value);
            worstValue = Math.max(worstValue, value);
        }
        const heavy = bestIndex();

        const gravitational = 2 * Math.exp((-8 * iteration) / iterations);
        yield frame(
            new Map<number, EntityState>([[heavy, "sorted"]]),
            `Iteration ${iteration}: G = ${gravitational.toFixed(3)}, best f = ${currentBest.toFixed(3)}, worst f = ${worstValue.toFixed(3)}.`,
            2,
            { G: Math.round(gravitational * 1000) / 1000 },
        );
        step += 1;

        const rawMass = values.map((value) =>
            (value - worstValue) / (currentBest - worstValue + 1e-12),
        );
        const rawSum = rawMass.reduce((total, value) => total + value, 0);
        const mass =
            rawSum > 1e-12
                ? rawMass.map((value) => value / rawSum)
                : rawMass.map(() => 1 / agents);
        yield frame(
            new Map<number, EntityState>([[heavy, "sorted"]]),
            `Normalized the masses; the heaviest particle is #${heavy} with M = ${(mass[heavy] ?? 0).toFixed(3)}.`,
            3,
            { heaviest: heavy },
        );
        step += 1;

        yield frame(new Map(), "Resetting every acceleration to zero.", 4);
        step += 1;

        for (let i = 0; i < agents; i += 1) {
            let acceleration = 0;
            for (let j = 0; j < agents; j += 1) {
                if (i === j) {
                    continue;
                }
                const gap = (positions[j] as number) - (positions[i] as number);
                acceleration +=
                    (gravitational * (mass[j] ?? 0) * gap) / (gap * gap + epsilon);
            }
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [heavy, "highlight"],
                ]),
                `Particle #${i} feels a net acceleration of ${acceleration.toFixed(3)} toward the heavy particles.`,
                5,
                { acceleration: Math.round(acceleration * 1000) / 1000 },
            );
            step += 1;

            const before = positions[i] as number;
            velocities[i] = 0.8 * (velocities[i] as number) + acceleration;
            positions[i] = Math.max(low, Math.min(high, before + (velocities[i] as number)));
            evaluations += 1;
            const improved = objective(positions[i] as number) < objective(before);
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "active"]]),
                `Particle #${i} moved from ${before.toFixed(2)} to ${(positions[i] as number).toFixed(2)}.`,
                6,
                { particle: i },
            );
            step += 1;
        }

        const roundBest = bestIndex();
        if (objective(positions[roundBest] as number) < bestValue) {
            bestValue = objective(positions[roundBest] as number);
            bestPosition = positions[roundBest] as number;
        }

        yield frame(
            new Map<number, EntityState>([[roundBest, "sorted"]]),
            `Iteration ${iteration} complete; best so far is x = ${bestPosition.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
            7,
        );
        step += 1;
    }

    iteration = iterations;
    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Finished after ${evaluations} evaluations; best is x = ${bestPosition.toFixed(2)}, f = ${bestValue.toFixed(3)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine each candidate as a planet whose mass grows with how good its solution is. Better particles pull worse ones toward them, and the strength of gravity fades over time so the swarm settles instead of oscillating forever.",
        invariants: [
            "Every position stays inside the search interval after clamping.",
            "The recorded best objective never increases.",
            "The gravitational constant decreases monotonically with each iteration.",
        ],
        correctness:
            "The force on a particle is a weighted average of directions toward better particles, since masses are non-negative and sum to one. Following that direction decreases the objective on a smooth unimodal landscape, and the decaying G turns early exploration into late exploitation. Tracking the best-so-far makes the returned value at least as good as any visited point.",
        complexityRationale:
            "Each iteration computes all ordered pairs of particles for the force sum, which is O(agents²), repeated for O(iterations). Only one array per particle property is stored, so memory is O(agents).",
        uses: [
            "Continuous engineering design with many real-valued parameters",
            "Training small neural networks when gradients are unavailable",
            "Feature-weight tuning for a black-box objective",
        ],
        references: [
            "Rashedi, Nezamabadi-pour, and Saryazdi, GSA: A Gravitational Search Algorithm, Information Sciences, 2009",
            "Engelbrecht, Fundamentals of Computational Swarm Intelligence, Wiley, 2005",
        ],
        workedExample:
            "With two particles at 2 and 8, the fitness values are 1.5 and 25.5. The better particle at 2 gets the larger mass, so the acceleration on the particle at 8 points left, toward 2. After the velocity update it moves left, and the process repeats until both cluster around x = 3.",
    },
    id: "gravitational-search",
    name: "Gravitational Search Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · agents²)", space: "O(agents)" },
    defaultInput: { agents: 6, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize N agents with random positions in [lo, hi] and zero velocity",
        "evaluate fitness f(x_i) for every agent",
        "best ← argmin f, worst ← argmax f; G ← G0 · e^(-α·t/T)",
        "mass[i] ← (f[i] - f[worst]) / (f[best] - f[worst] + ε); normalize the masses",
        "for each agent i: acceleration ← 0",
        "for each other agent j: R ← |x_j - x_i|; acceleration ← acceleration + G·mass[j]·(x_j - x_i)/(R² + ε)",
        "velocity[i] ← 0.8·velocity[i] + acceleration; position[i] ← clamp(position[i] + velocity[i])",
        "next iteration t ← t + 1",
        "done: return the best position found",
    ],
};

export default module;
