/**
 * threshold-accepting.ts – Threshold Accepting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Threshold accepting is a deterministic cousin of simulated annealing. It
 * walks over a set of candidate points and always accepts a move that improves
 * the objective, but also accepts a worsening move as long as the increase is
 * no larger than a threshold T. The threshold starts high and is lowered on a
 * fixed schedule, so early steps roam freely and later steps behave like plain
 * hill climbing. Here the landscape is one dimensional:
 *
 *     minimize f(x) = (x - 3)^2 + 0.5   on [0, 10]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) objective evaluations
 *   Space: O(1) beyond the fixed grid of drawn points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bars are a fixed grid of candidate x values; height is f(x).
 *   - The current point is BLUE (active).
 *   - The proposed point is YELLOW (comparing).
 *   - An accepted move turns GREEN (sorted); a rejected one turns RED (error).
 *   - The best point seen so far is PINK (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LOW = 0;
const HIGH = 10;
const STEP = 0.5;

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

function makeBars(states: Map<number, EntityState>): VisualEntity[] {
    const count = Math.round((HIGH - LOW) / STEP) + 1;
    return Array.from({ length: count }, (_, index) => {
        const x = LOW + index * STEP;
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: x.toFixed(1),
            value: Math.round(objective(x) * 100) / 100,
            state: states.get(index) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, x },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { iterations?: number; seed?: number } | null) ?? {};
    const iterations = Math.max(1, Math.min(30, Math.floor(cfg.iterations ?? 20)));
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const count = Math.round((HIGH - LOW) / STEP) + 1;
    const xAt = (index: number): number => LOW + index * STEP;

    let current = 15;
    let best = current;
    let threshold = 1.5;
    let step = 0;

    const states = (overrides: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const result = new Map<number, EntityState>();
        result.set(best, "highlight");
        result.set(current, "active");
        overrides.forEach((state, index) => result.set(index, state));
        return result;
    };

    const frame = (
        overrides: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(states(overrides)),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            current: xAt(current),
            best: xAt(best),
            bestObjective: Math.round(objective(xAt(best)) * 100) / 100,
            threshold: Math.round(threshold * 1000) / 1000,
            ...extra,
        },
    });

    yield frame(new Map(), "Fixed grid of candidate points, height = objective value.", 0);
    step += 1;

    yield frame(new Map(), `Start at x = ${xAt(current)} with threshold T = ${threshold}.`, 1);
    step += 1;

    yield frame(new Map([[best, "sorted"]]), `Initial best is x = ${xAt(best)}.`, 4);
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const magnitude = 1 + Math.floor(rnd() * 3);
        const direction = rnd() < 0.5 ? -1 : 1;
        const proposed = Math.max(0, Math.min(count - 1, current + direction * magnitude));

        yield frame(
            new Map([[proposed, "comparing"]]),
            `Iteration ${iteration}: propose x = ${xAt(proposed)}.`,
            2,
            { iteration, proposed: xAt(proposed) },
        );
        step += 1;

        const delta = objective(xAt(proposed)) - objective(xAt(current));
        const accepted = delta <= threshold;
        if (accepted) {
            current = proposed;
        }

        yield frame(
            new Map([[proposed, accepted ? "sorted" : "error"]]),
            accepted
                ? `Change ${delta.toFixed(2)} ≤ T = ${threshold.toFixed(2)} – accept the move.`
                : `Change ${delta.toFixed(2)} > T = ${threshold.toFixed(2)} – reject the move.`,
            3,
            { iteration, delta: Math.round(delta * 100) / 100, accepted },
        );
        step += 1;

        if (objective(xAt(current)) < objective(xAt(best))) {
            best = current;
            yield frame(new Map([[best, "sorted"]]), `New best: x = ${xAt(best)}.`, 4, {
                iteration,
            });
            step += 1;
        }

        threshold = Math.max(0.05, threshold * 0.9);
        yield frame(new Map(), `Cool down: T = ${threshold.toFixed(3)}.`, 5, { iteration });
        step += 1;
    }

    yield frame(
        new Map([[best, "sorted"]]),
        `Done: best x = ${xAt(best)} with f = ${objective(xAt(best)).toFixed(2)}.`,
        6,
        { bestObjective: Math.round(objective(xAt(best)) * 100) / 100 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine walking on a landscape where you are allowed to go uphill a little. The threshold is how much uphill you tolerate. Early on it is generous, so you can escape a shallow valley; as it shrinks you settle into the best nearby basin. Unlike simulated annealing, the decision is a plain comparison rather than a random acceptance probability, so a fixed seed reproduces the whole walk exactly.",
        invariants: [
            "The best objective seen so far never increases.",
            "Every accepted move satisfies f(next) − f(current) ≤ T.",
            "The threshold is non-increasing across iterations.",
        ],
        correctness:
            "Threshold accepting is a heuristic, so it has no guarantee of reaching the global optimum on an arbitrary landscape. On this unimodal quadratic the argument is simpler: any point whose neighbor is worse can still be left while T is large, and once T is smaller than the gap between basins the walk becomes hill climbing. Since the best point is recorded separately, the reported answer is at worst the best point ever visited.",
        complexityRationale:
            "Each iteration evaluates one neighbor and one comparison, so the running time is O(iterations). The grid is fixed and sized by the range and step, and the only mutable state is a few indices and scalars, so the extra space is O(1).",
        uses: [
            "Discrete optimization when a probabilistic acceptance rule is unwanted",
            "Scheduling and layout problems with noisy cost functions",
            "A deterministic baseline next to simulated annealing",
        ],
        references: [
            "Dueck and Scheuer, Threshold Accepting: A General Purpose Optimization Algorithm Appearing Superior to Simulated Annealing, Journal of Computational Physics, 1990",
            "Kirkpatrick, Gelatt, and Vecchi, Optimization by Simulated Annealing, Science, 1983",
        ],
        workedExample:
            "Start at x = 7.5 with T = 1.5. Proposing x = 6.5 lowers f from 21.75 to 12.75, a change of −9.0, so the move is accepted. Later, with T = 0.1, proposing x = 5.0 from x = 3.5 raises f from 0.75 to 4.5, a change of +3.75 that exceeds T, so the move is rejected and the walk stays near the minimum.",
    },
    id: "threshold-accepting",
    name: "Threshold Accepting",
    category: "searching",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: { iterations: 20, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "evaluate f on a fixed grid of candidate points",
        "pick a starting point x and an initial threshold T",
        "propose a neighbor y = x + step",
        "if f(y) ≤ f(x) + T: accept the move, x ← y",
        "if f(x) is a new best: remember it",
        "lower T on the cooling schedule",
        "done: report the best point found",
    ],
};

export default module;
