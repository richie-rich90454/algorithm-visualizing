/**
 * harmony-search.ts - Harmony Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A population-based metaheuristic modeled on musicians improvising together.
 * A memory of candidate solutions is kept; each round improvises a new
 * candidate either by copying a stored value (probability HMCR) or by choosing
 * a fresh random value, optionally nudging the copied value by a small pitch
 * adjustment (probability PAR). If the new harmony beats the worst entry, it
 * replaces it. Here the problem is one dimensional:
 *
 *     minimize f(x) = (x - 3)^2 + 0.5   on [0, 10]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * memorySize) - one improvisation per iteration
 *   Space: O(memorySize) for the harmony memory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The harmony memory is drawn as bars, one per stored solution.
 *   - The entry being copied is YELLOW (comparing).
 *   - A replaced worst entry flashes RED (swapped).
 *   - The current best harmony is GREEN (sorted).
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

/** A tiny deterministic linear congruential generator (numerical recipes constants). */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { iterations?: number; memory?: number; seed?: number } | null) ?? {};
    const iterations = Math.max(1, Math.min(60, Math.floor(cfg.iterations ?? 25)));
    const memorySize = Math.max(3, Math.min(7, Math.floor(cfg.memory ?? 5)));
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const low = 0;
    const high = 10;
    const hmcr = 0.8;
    const par = 0.5;
    const bandwidth = (high - low) * 0.05;
    const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

    const memory = Array.from({ length: memorySize }, () => low + rnd() * (high - low));
    let evaluations = memorySize;
    let step = 0;

    const bestIndex = (): number => {
        let best = 0;
        for (let index = 1; index < memory.length; index += 1) {
            if (objective(memory[index] as number) < objective(memory[best] as number)) {
                best = index;
            }
        }
        return best;
    };
    const worstIndex = (): number => {
        let worst = 0;
        for (let index = 1; index < memory.length; index += 1) {
            if (objective(memory[index] as number) > objective(memory[worst] as number)) {
                worst = index;
            }
        }
        return worst;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(memory, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            best: Math.round((memory[bestIndex()] as number) * 100) / 100,
            bestObjective: Math.round(objective(memory[bestIndex()] as number) * 100) / 100,
            evaluations,
            ...extra,
        },
    });

    yield frame(new Map(), "Harmony memory seeded with random values in [0, 10].", 0, {
        memorySize,
    });
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        let candidate: number;
        let source = -1;
        let adjusted = false;
        if (rnd() < hmcr) {
            source = Math.floor(rnd() * memorySize);
            candidate = memory[source] as number;
            yield frame(
                new Map([[source, "comparing"]]),
                `Iteration ${iteration}: copy memory entry ${source} (${candidate.toFixed(2)}).`,
                1,
                { iteration, candidate: Math.round(candidate * 100) / 100 },
            );
            step += 1;
            if (rnd() < par) {
                const delta = (rnd() * 2 - 1) * bandwidth;
                candidate = Math.max(low, Math.min(high, candidate + delta));
                adjusted = true;
            }
        } else {
            candidate = low + rnd() * (high - low);
            yield frame(
                new Map(),
                `Iteration ${iteration}: no memory hit, improvise randomly (${candidate.toFixed(2)}).`,
                1,
                { iteration, candidate: Math.round(candidate * 100) / 100 },
            );
            step += 1;
        }

        yield frame(
            source >= 0 ? new Map([[source, "highlight"]]) : new Map(),
            adjusted
                ? `Pitch adjustment moves the candidate to ${candidate.toFixed(2)}.`
                : `No pitch adjustment; the candidate stays at ${candidate.toFixed(2)}.`,
            2,
            { iteration, candidate: Math.round(candidate * 100) / 100, adjusted },
        );
        step += 1;

        evaluations += 1;
        const worst = worstIndex();
        const improved = objective(candidate) < objective(memory[worst] as number);
        if (improved) {
            memory[worst] = candidate;
        }
        yield frame(
            improved
                ? new Map<number, EntityState>([
                      [worst, "swapped"],
                      [bestIndex(), "sorted"],
                  ])
                : new Map([[worst, "comparing"]]),
            improved
                ? `Candidate ${candidate.toFixed(2)} replaces the worst entry ${worst}.`
                : `Candidate ${candidate.toFixed(2)} is not better than the worst; memory unchanged.`,
            3,
            { iteration, candidate: Math.round(candidate * 100) / 100, improved },
        );
        step += 1;
    }

    const best = memory[bestIndex()] as number;
    yield frame(
        new Map(
            memory.map(
                (_, index) =>
                    [index, index === bestIndex() ? "sorted" : "idle"] as [number, EntityState],
            ),
        ),
        `Done: best x = ${best.toFixed(3)} with f = ${objective(best).toFixed(3)}.`,
        4,
        {
            root: Math.round(best * 1000) / 1000,
            objective: Math.round(objective(best) * 1000) / 1000,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of each stored solution as a note a musician remembers. A new improvisation mostly reuses remembered notes (HMCR), occasionally bends one slightly (PAR), and now and then invents a brand new note. If the new tune is better than the worst remembered one, it takes its place, so the memory gradually drifts toward good regions.",
        invariants: [
            "The harmony memory always contains exactly memorySize candidates.",
            "A replacement only happens when the candidate improves on the worst stored objective.",
            "The best objective in memory never increases.",
        ],
        correctness:
            "Harmony search is a stochastic heuristic, not an exact algorithm, so it has no correctness guarantee for arbitrary landscapes. What can be proved is monotonicity: the memory's best objective is non-increasing because a candidate replaces an entry only if it is strictly better than the current worst. On a convex one-dimensional function with enough improvisations it concentrates near the minimizer with high probability.",
        complexityRationale:
            "Each iteration improvises one candidate with O(1) work per dimension plus an O(memorySize) scan for the worst entry, so the total is O(iterations * memorySize). The memory holds memorySize scalars, giving O(memorySize) space.",
        uses: [
            "Tuning continuous parameters when gradients are unavailable",
            "Engineering design optimization with black-box simulators",
            "Teaching population-based metaheuristics",
        ],
        references: [
            "Geem, Kim, and Loganathan, A New Heuristic Optimization Algorithm: Harmony Search, Simulation, 2001",
            "Yang, Nature-Inspired Optimization Algorithms, Chapter on harmony search",
        ],
        workedExample:
            "With memory [8.9, 1.2, 6.4, 2.0, 5.1] and target 3, a copy of 2.0 followed by a pitch adjustment of +0.3 gives 2.3, whose objective 1.0 beats the worst entry 8.9, so 8.9 is replaced.",
    },
    id: "harmony-search",
    name: "Harmony Search",
    category: "searching",
    complexity: { time: "O(iterations × memory)", space: "O(memory)" },
    defaultInput: { iterations: 25, memory: 5, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "fill the harmony memory with random solutions",
        "improvise a new harmony: copy a stored value with probability HMCR",
        "adjust it by a small random amount with probability PAR",
        "replace the worst memory entry when the new harmony is better",
        "done: report the best value found",
    ],
};

export default module;
