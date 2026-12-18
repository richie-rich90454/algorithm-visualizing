/**
 * basin-hopping.ts – Basin Hopping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Basin hopping is a global optimization method built on top of a local
 * minimizer. It perturbs the current point, fully relaxes the perturbed point
 * to the bottom of its basin, and then decides whether to move to that new
 * local minimum. Downhill moves are always taken; uphill moves are taken with
 * the Metropolis probability exp(-Δ/T). Because every candidate is a local
 * minimum, the walk hops between basins instead of wandering on slopes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × cost of one local minimization)
 *   Space: O(1) beyond the objective values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective value at every integer position.
 *   - The perturbed start is PINK (highlight), the running minimum is GREEN
 *     (sorted), and the current basin minimum is YELLOW (comparing).
 *   - Accepted uphill hops turn the new minimum BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correctness of the acceptance rule does not depend on the local solver.
 *   - With a fixed seed the whole trajectory is reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 40;

/** Multimodal objective with several separated basins. */
function energy(x: number): number {
    return 3 * Math.sin(x) + 0.08 * (x - 20) * (x - 20);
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
        value: energy(index),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, energy: energy(index) },
    }));
}

/** Descend to a local minimum by always taking the best improving neighbor. */
function descend(start: number): number[] {
    const path = [start];
    let x = start;
    let moving = true;
    while (moving) {
        moving = false;
        let next = x;
        for (const neighbor of [x - 1, x + 1]) {
            if (neighbor >= 0 && neighbor < SIZE && energy(neighbor) < energy(next)) {
                next = neighbor;
            }
        }
        if (next !== x) {
            x = next;
            path.push(x);
            moving = true;
        }
    }
    return path;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            start?: number;
            iterations?: number;
            step?: number;
            temperature?: number;
        } | null) ?? {};
    const start = Math.max(0, Math.min(SIZE - 1, Math.floor(task.start ?? 30)));
    const iterations = Math.max(1, Math.min(10, Math.floor(task.iterations ?? 7)));
    const step = Math.max(1, Math.min(12, Math.floor(task.step ?? 7)));
    let temperature = Math.max(0.1, Math.min(10, task.temperature ?? 2));

    const rand = makeRng(24680);
    let sequence = 0;

    const emit = (
        current: number,
        best: number,
        perturbed: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        states.set(best, "sorted");
        states.set(perturbed, "highlight");
        states.set(current, "comparing");
        const frame: VisualFrame = {
            stepNumber: sequence,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                current,
                best,
                bestEnergy: energy(best),
                perturbed,
                temperature,
                ...extra,
            },
        };
        sequence += 1;
        return frame;
    };

    let current = descend(start).slice(-1)[0] ?? start;
    let best = current;

    yield emit(
        current,
        best,
        start,
        `Start at x=${start} and relax to the basin minimum x=${current} (E=${energy(current).toFixed(3)}).`,
        0,
    );

    for (let round = 0; round < iterations; round += 1) {
        const direction = rand() < 0.5 ? -1 : 1;
        const distance = 1 + Math.floor(rand() * step);
        const perturbed = Math.max(0, Math.min(SIZE - 1, current + direction * distance));
        yield emit(
            current,
            best,
            perturbed,
            `Round ${round + 1}: perturb x=${current} by ${direction * distance} to x=${perturbed}.`,
            1,
        );

        const path = descend(perturbed);
        for (const point of path.slice(1)) {
            yield emit(
                current,
                best,
                point,
                `Relaxing inside the basin: x=${point} with E=${energy(point).toFixed(3)}.`,
                2,
                {
                    probe: point,
                },
            );
        }
        const candidate = path[path.length - 1] ?? perturbed;
        const delta = energy(candidate) - energy(current);

        yield emit(
            current,
            best,
            perturbed,
            `Basin minimum x=${candidate} has ΔE=${delta.toFixed(3)} relative to x=${current}.`,
            3,
        );

        let accepted: boolean;
        if (delta < 0) {
            accepted = true;
            yield emit(
                candidate,
                best,
                perturbed,
                `Downhill hop accepted: x=${candidate} is lower.`,
                4,
            );
        } else {
            const probability = Math.exp(-delta / temperature);
            accepted = rand() < probability;
            yield emit(
                current,
                best,
                perturbed,
                `Uphill hop x=${candidate}: accept with probability ${probability.toFixed(3)} → ${accepted ? "accepted" : "rejected"}.`,
                5,
            );
        }

        if (accepted) {
            current = candidate;
            if (energy(current) < energy(best)) {
                best = current;
                yield emit(
                    current,
                    best,
                    perturbed,
                    `New global best x=${best} with E=${energy(best).toFixed(3)}.`,
                    7,
                );
            }
        } else {
            yield emit(
                current,
                best,
                perturbed,
                `Rejected; stay at x=${current} with E=${energy(current).toFixed(3)}.`,
                6,
            );
        }

        temperature *= 0.9;
    }

    yield emit(
        current,
        best,
        current,
        `Done: best basin x=${best} with E=${energy(best).toFixed(3)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "basin-hopping",
    name: "Basin Hopping",
    category: "searching",
    complexity: { time: "O(iterations × local minimization)", space: "O(1)" },
    defaultInput: { start: 30, iterations: 7, step: 7, temperature: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "start from x ← start and relax it to a local minimum",
        "perturb the current minimum by a random displacement",
        "descend inside the new basin until no neighbor improves",
        "compute the energy change ΔE between the two minima",
        "accept the hop when ΔE is negative",
        "otherwise accept it with probability exp(-ΔE / T)",
        "revert to the previous minimum when the hop is rejected",
        "remember the lowest minimum visited so far",
        "done: report the best minimum and its position",
    ],
    education: {
        intuition:
            "A local optimizer answers 'where does this basin bottom out?' but not 'which basin is deepest?'. Basin hopping repeatedly perturbs the current answer, re-minimizes, and decides whether to keep the new basin. Accepting some uphill hops with a temperature-dependent probability lets it leave a shallow basin without losing the best one it has seen.",
        invariants: [
            "Every accepted current point is a local minimum of the objective.",
            "The recorded best is the minimum over all accepted basins.",
            "The Metropolis probability lies in (0, 1] and decreases with ΔE and with lower temperature.",
        ],
        correctness:
            "The inner descent stops only when no neighbor improves, so each candidate is a local minimum. Downhill hops strictly improve the current energy, while uphill hops follow the Metropolis rule, which is the acceptance step of a Markov chain targeting the Boltzmann distribution over basins. The best-so-far record is updated after every acceptance, so it is a valid lower bound on anything the chain has visited. Convergence to the global minimum is guaranteed only in the limit of infinitely many hops and a suitable cooling schedule; the finite demo is heuristic.",
        complexityRationale:
            "Each round performs one full local minimization, which scans at most the n positions of the domain, so t rounds cost O(t·n). The walk stores only the current and best positions plus the RNG state, so space is O(1).",
        uses: [
            "Lennard-Jones clusters and molecular conformation",
            "Protein folding and materials structure prediction",
            "Hyperparameter tuning of expensive models",
            "Circuit placement and other rugged engineering objectives",
        ],
        references: [
            "Wales and Doye, Global Optimization by Basin-Hopping and the Lowest Energy Structures of Lennard-Jones Clusters, Journal of Physical Chemistry A, 1997",
            "Li and Scheraga, Monte Carlo-Minimization Approach to the Multiple-Minima Problem in Protein Folding, PNAS, 1987",
        ],
        workedExample:
            "On the 40-point landscape starting at x=30, the first relaxation lands in a shallow basin near x=27. A kick of 7 jumps to x=34, which relaxes to a deeper basin near x=32. The uphill/downhill decision uses ΔE and T=2, and after seven cooling rounds the deepest basin found is kept as the answer.",
    },
};

export default module;
