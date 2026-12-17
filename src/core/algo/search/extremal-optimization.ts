/**
 * extremal-optimization.ts – Extremal Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Extremal optimization searches by attacking the worst part of a solution
 * instead of the whole solution at once. For a spin configuration it scores
 * every spin by its local contribution to the energy, ranks the spins from
 * worst to best, and flips one spin chosen with a power-law probability
 *   P(rank k) ∝ k^(−τ).
 * The heavy tail means the worst spin is usually chosen, but a good spin is
 * occasionally disturbed, which keeps the search from freezing in a local
 * optimum. It is the local-search counterpart of self-organized criticality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · n²) to recompute the local fields
 *   Space: O(n²) for the coupling matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show each spin's local fitness; the sign of the spin is in the label.
 *   - The worst spin is YELLOW (comparing), the chosen one is PINK (pivot),
 *     and a just-flipped spin is BLUE (swapped).
 *   - The best spin seen in the step is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A flip can increase the energy, so the current energy is not monotone;
 *     only the recorded best is.
 *   - The power-law exponent τ controls how greedily the worst spin is chosen.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SPINS = 10;

/** Deterministic symmetric coupling matrix with mixed signs. */
function couplings(): number[][] {
    const j: number[][] = Array.from({ length: SPINS }, () => new Array<number>(SPINS).fill(0));
    for (let a = 0; a < SPINS; a += 1) {
        for (let b = a + 1; b < SPINS; b += 1) {
            const value = ((a * 7 + b * 13) % 5) - 2;
            j[a]![b] = value;
            j[b]![a] = value;
        }
    }
    return j;
}

const J = couplings();

/** Ising energy E = -Σ_{a<b} J[a][b]·s[a]·s[b]. */
function energy(spins: number[]): number {
    let total = 0;
    for (let a = 0; a < spins.length; a += 1) {
        for (let b = a + 1; b < spins.length; b += 1) {
            total -= (J[a]![b] as number) * (spins[a] as number) * (spins[b] as number);
        }
    }
    return total;
}

/** Local fitness of each spin: s[a] times its local field. */
function fitness(spins: number[]): number[] {
    return spins.map((spin, a) => {
        let field = 0;
        for (let b = 0; b < spins.length; b += 1) {
            field += (J[a]![b] as number) * (spins[b] as number);
        }
        return spin * field;
    });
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

function makeBars(
    spins: number[],
    fit: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return spins.map((spin, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${spin > 0 ? "+" : "−"}${Math.abs(fit[index] as number).toFixed(2)}`,
        value: fit[index] as number,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, spin, fitness: fit[index] as number },
    }));
}

/**
 * The Extremal Optimization generator.
 *
 * @param input `{ steps, tau, seed }` tuning the search.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { steps?: number; tau?: number; seed?: number } | null) ?? {};
    const steps = Math.max(4, Math.min(80, Math.floor(task.steps ?? 40)));
    const tau = Math.max(0.5, Math.min(3, task.tau ?? 1.4));
    const rand = makeRng(Math.floor(task.seed ?? 987654321));

    const spins: number[] = Array.from({ length: SPINS }, () => (rand() < 0.5 ? -1 : 1));
    let current = energy(spins);
    let best = current;
    const bestSpins: number[] = [...spins];
    let step = 0;

    const emit = (
        fit: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(spins, fit, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { energy: current, best, spins: [...spins], ...meta },
        };
        step += 1;
        return frame;
    };

    let fit = fitness(spins);
    yield emit(
        fit,
        new Map(),
        `Start from a random configuration with energy ${current.toFixed(3)}.`,
        0,
        {},
    );

    // Precompute the rank weights once.
    const weights = Array.from({ length: SPINS }, (_, index) => Math.pow(index + 1, -tau));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

    for (let iteration = 0; iteration < steps; iteration += 1) {
        yield emit(
            fit,
            new Map(),
            `Step ${iteration + 1}: refine the worst part of the configuration.`,
            1,
            {},
        );

        fit = fitness(spins);
        const worst = fit.indexOf(Math.max(...fit));
        yield emit(
            fit,
            new Map<number, EntityState>([[worst, "comparing"]]),
            `Compute local fitness; spin ${worst} contributes the most (${(fit[worst] as number).toFixed(3)}).`,
            1,
            { worst },
        );

        const ranked = Array.from({ length: SPINS }, (_, index) => index).sort(
            (a, b) => (fit[b] as number) - (fit[a] as number),
        );
        const rankStates = new Map<number, EntityState>();
        ranked.forEach((spin, rank) => rankStates.set(spin, rank === 0 ? "comparing" : "idle"));
        yield emit(
            fit,
            rankStates,
            `Rank the spins from worst (rank 1) to best (rank ${SPINS}).`,
            2,
            { ranking: ranked.join(",") },
        );

        // Draw a rank from the power law.
        let draw = rand() * totalWeight;
        let chosenRank = 0;
        while (chosenRank < SPINS - 1 && draw > (weights[chosenRank] as number)) {
            draw -= weights[chosenRank] as number;
            chosenRank += 1;
        }
        const chosen = ranked[chosenRank] as number;
        yield emit(
            fit,
            new Map<number, EntityState>([[chosen, "pivot"]]),
            `Power-law draw picks rank ${chosenRank + 1}: flip spin ${chosen}.`,
            3,
            { chosen, chosenRank: chosenRank + 1 },
        );

        spins[chosen] = -(spins[chosen] as number);
        current = energy(spins);
        const improved = current < best;
        if (improved) {
            best = current;
            for (let index = 0; index < SPINS; index += 1) {
                bestSpins[index] = spins[index] as number;
            }
        }
        fit = fitness(spins);
        yield emit(
            fit,
            new Map<number, EntityState>([[chosen, "swapped"]]),
            `Flip it: energy is now ${current.toFixed(3)}${improved ? " – a new best" : ""}.`,
            4,
            { improved },
        );
    }

    fit = fitness(spins);
    yield emit(fit, new Map(), `Done: lowest energy seen was ${best.toFixed(3)}.`, 5, {
        bestSpins: bestSpins.join(","),
    });
}

/** The Extremal Optimization module, registered with the engine. */
const module: AlgorithmModule = {
    id: "extremal-optimization",
    name: "Extremal Optimization",
    category: "searching",
    complexity: { time: "O(steps · n²)", space: "O(n²)" },
    defaultInput: { steps: 40, tau: 1.4, seed: 987654321 },
    visualType: "array",
    run,
    pseudocode: [
        "start from a random spin assignment and evaluate its energy",
        "repeat for a fixed number of steps: fitness[i] ← s[i] · Σ[j] J[i][j]·s[j]",
        "  rank the spins from worst to best fitness",
        "  pick rank k with probability ∝ k^(−τ)",
        "  flip spin s[k] and update the energy",
        "done: report the lowest energy seen",
    ],
    education: {
        intuition:
            "Rather than improving a whole solution, extremal optimization improves the worst component. Each spin is scored by how badly it fits its neighbors, and the worst one is usually flipped. A power-law selection leaves a small chance for better spins to move too, which injects just enough noise to escape local optima.",
        invariants: [
            "The spin configuration always contains one value per spin, either +1 or −1.",
            "The recorded best energy is the minimum of all energies visited so far.",
            "The rank probabilities form a valid distribution because the weights are positive.",
        ],
        correctness:
            "Each step produces a valid spin configuration by flipping exactly one spin, so the search always stays in the feasible set. Because the final report takes the minimum over every visited configuration, it can never be worse than the initial energy and never better than the global minimum. The power-law draw uses cumulative weights, so every rank has positive probability and the selection is well defined. The method is a heuristic: it offers no optimality guarantee, only monotone improvement of the recorded best.",
        complexityRationale:
            "Computing the local field of one spin costs O(n), and doing it for all n spins costs O(n²) per step. Recomputing the energy is also O(n²). Over the fixed number of steps this is O(steps · n²) time, and the coupling matrix needs O(n²) space.",
        uses: [
            "Spin glasses and other frustrated physical systems",
            "Graph partitioning and coloring",
            "Scheduling and assignment heuristics",
            "Any optimization with a natural component-level cost",
        ],
        references: [
            "Boettcher and Percus, Optimization with Extremal Dynamics, Physical Review Letters, 2001",
            "Boettcher and Percus, Nature's Way of Optimizing, Artificial Intelligence, 2000",
        ],
        workedExample:
            "On ten spins with mixed couplings, the first ranking puts the spin with the largest positive local field first. Flipping it lowers the energy most of the time, but a rank-4 draw can flip a good spin and raise the energy temporarily; the best tracker keeps the earlier configuration, so the reported minimum is unaffected.",
    },
};

export default module;
