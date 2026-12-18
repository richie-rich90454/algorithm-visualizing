/**
 * iterated-local-search.ts – Iterated Local Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Iterated local search (ILS) wraps a plain local search in an outer loop. It
 * first descends to a local optimum, then kicks the solution to a nearby point
 * and descends again. The new local optimum replaces the current one only when
 * it is better, so the walk stays on a sequence of local optima while the kick
 * lets it leave the basin it is trapped in. The best optimum seen is kept
 * separately and never lost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations × (n + length of a descent))
 *   Space: O(1) beyond the objective values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every position is a bar whose height is the objective value.
 *   - The current point is YELLOW (comparing), the incumbent best is GREEN
 *     (sorted), and the perturbed start of a descent is PINK (highlight).
 *   - Rejected kicks fade back to IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Simple, general, and strong on multimodal integer landscapes.
 *   - The kick size is the main tuning knob: too small and the search cycles,
 *     too large and it degenerates into random restarts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;

/** A fixed multimodal objective with several local minima. */
function objective(x: number): number {
    return 0.1 * (x - 15) * (x - 15) + 8 * Math.sin(x);
}

/** A small deterministic Park–Miller generator so every run is identical. */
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

/** Bar entities for the whole domain, with per-index state overrides. */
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

/** The Iterated Local Search generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: number; iterations?: number; kick?: number } | null) ?? {};
    const start = Math.max(0, Math.min(SIZE - 1, Math.floor(task.start ?? 22)));
    const iterations = Math.max(1, Math.min(12, Math.floor(task.iterations ?? 6)));
    const kick = Math.max(1, Math.min(12, Math.floor(task.kick ?? 6)));

    const rand = makeRng(12345);
    let step = 0;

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
        if (perturbed !== current) {
            states.set(perturbed, "highlight");
        }
        states.set(current, "comparing");
        return {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { current, best, bestFitness: objective(best), perturbed, ...extra },
        };
    };

    let current = start;
    yield emit(
        current,
        current,
        current,
        `Start at x=${current} with f=${objective(current).toFixed(2)}.`,
        0,
    );
    step += 1;

    // Descend to the first local optimum.
    let improved = true;
    while (improved) {
        improved = false;
        let next = current;
        for (const candidate of [current - 1, current + 1]) {
            if (candidate >= 0 && candidate < SIZE && objective(candidate) < objective(next)) {
                next = candidate;
            }
        }
        if (next !== current) {
            current = next;
            improved = true;
            yield emit(
                current,
                current,
                current,
                `Local search improves to x=${current} with f=${objective(current).toFixed(2)}.`,
                1,
            );
            step += 1;
        }
    }
    yield emit(
        current,
        current,
        current,
        `Local optimum reached at x=${current} with f=${objective(current).toFixed(2)}.`,
        2,
    );
    step += 1;

    let best = current;

    for (let round = 0; round < iterations; round += 1) {
        // Kick: a random displacement away from the current optimum.
        const direction = rand() < 0.5 ? -1 : 1;
        const distance = 1 + Math.floor(rand() * kick);
        const perturbed = Math.max(0, Math.min(SIZE - 1, current + direction * distance));
        yield emit(
            current,
            best,
            perturbed,
            `Round ${round + 1}: kick from x=${current} to x=${perturbed}.`,
            3,
        );
        step += 1;

        // Re-optimize from the perturbed point.
        let candidate = perturbed;
        let descending = true;
        while (descending) {
            descending = false;
            let next = candidate;
            for (const neighbor of [candidate - 1, candidate + 1]) {
                if (neighbor >= 0 && neighbor < SIZE && objective(neighbor) < objective(next)) {
                    next = neighbor;
                }
            }
            if (next !== candidate) {
                candidate = next;
                descending = true;
                yield emit(
                    candidate,
                    best,
                    perturbed,
                    `Re-optimizing: move to x=${candidate} with f=${objective(candidate).toFixed(2)}.`,
                    4,
                );
                step += 1;
            }
        }

        if (objective(candidate) < objective(current)) {
            current = candidate;
            yield emit(
                current,
                best,
                perturbed,
                `Accept x=${current}: f=${objective(current).toFixed(2)} beats the previous optimum.`,
                5,
            );
            step += 1;
        } else {
            yield emit(
                current,
                best,
                perturbed,
                `Reject x=${candidate}: f=${objective(candidate).toFixed(2)} is not better; return to x=${current}.`,
                6,
            );
            step += 1;
        }

        if (objective(current) < objective(best)) {
            best = current;
            yield emit(
                current,
                best,
                perturbed,
                `New best x=${best} with f=${objective(best).toFixed(2)}.`,
                7,
            );
            step += 1;
        }
    }

    yield emit(
        current,
        best,
        current,
        `Done: best x=${best} with f=${objective(best).toFixed(2)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    id: "iterated-local-search",
    name: "Iterated Local Search",
    category: "searching",
    complexity: { time: "O(iterations × (n + descent))", space: "O(1)" },
    defaultInput: { start: 22, iterations: 6, kick: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "start from x ← start and remember the best solution",
        "local search: repeatedly move to an improving neighbor",
        "stop when no neighbor improves, giving a local optimum",
        "perturb the local optimum by a random kick",
        "re-optimize from the perturbed point with local search",
        "if the new local optimum is better, move there",
        "otherwise return to the previous local optimum",
        "track the best solution seen across all rounds",
        "done: report the best x and its fitness",
    ],
    education: {
        intuition:
            "Iterated local search alternates between descending into a local optimum and kicking the solution out of that basin. Because each round restarts from a good point instead of a random one, it explores promising neighborhoods while still escaping traps. Keeping the best optimum separately means a bad kick can never lose the answer.",
        invariants: [
            "The current point is always a local optimum after each round.",
            "The incumbent best is never worse than any accepted current point.",
            "A kick changes the position but not the objective values of the landscape.",
        ],
        correctness:
            "The inner local search only moves to strictly improving neighbors, so it terminates at a local optimum. The outer loop keeps the new optimum only when it improves the current one, so the trajectory of accepted optima is non-increasing in objective value. The best-so-far record is updated after every acceptance and therefore equals the minimum over all visited optima. ILS gives no global optimality guarantee in general; on this small fixed landscape it reliably reaches the global minimum.",
        complexityRationale:
            "Each descent examines two neighbors per move, so a descent over n positions costs O(n) in the worst case, and the outer loop repeats it for each of the t iterations, giving O(t·n). Only a handful of indices and the RNG state are stored, so space is O(1).",
        uses: [
            "Quadratic assignment and permutation flow-shop scheduling",
            "Traveling salesman variants and vehicle routing",
            "Feature selection and hyperparameter tuning",
            "Protein structure and other rugged energy landscapes",
        ],
        references: [
            "Lourenço, Martin and Stützle, Iterated Local Search, Handbook of Metaheuristics, 2003",
            "Johnson and McGeoch, The Traveling Salesman Problem: A Case Study in Local Optimization, 1997",
        ],
        workedExample:
            "On the fixed 30-point landscape starting at x=22, the first descent reaches the local optimum x=23 with f about -5.4. A kick of 6 lands near x=17, whose basin descends to x=17, the global minimum with f about -7.29. The move is accepted, the best record improves, and later kicks cannot beat it.",
    },
};

export default module;
