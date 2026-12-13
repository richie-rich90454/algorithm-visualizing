/**
 * moth-flame-optimization.ts - Moth-Flame Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MFO models moths navigating toward flames at night. Each moth flies in a
 * logarithmic spiral around a flame:
 *
 *     D = |flame_j - moth_i|
 *     moth_i ← D · e^θ · cos(2πθ) + flame_j,   θ ∈ [-1, 1]
 *
 * The flames are the best positions found so far, sorted from best to worst.
 * Their number shrinks linearly over the run, so late iterations focus on the
 * very best flame while early ones explore many. Here each moth is a
 * one-dimensional position minimizing
 *
 *     f(x) = (x - 3)² + 0.5   on [0, 10].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · moths log moths) for the repeated flame sort
 *   Space: O(moths) for moths and flames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per moth, at its current position.
 *   - The flame it circles is PINK (highlight); the best flame is GREEN
 *     (sorted).
 *   - The moth under update is YELLOW (comparing); a better new position
 *     flashes RED (swapped).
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
    const cfg = (input as { moths?: number; iterations?: number; seed?: number } | null) ?? {};
    const moths = clampInt(cfg.moths, 8, 3, 14);
    const iterations = clampInt(cfg.iterations, 24, 1, 60);
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 12345;
    const rnd = lcg(seed);

    const low = 0;
    const high = 10;
    const objective = (x: number): number => (x - 3) * (x - 3) + 0.5;

    const positions = Array.from({ length: moths }, () => low + rnd() * (high - low));
    let evaluations = moths;
    let iteration = 0;
    let step = 0;

    const sortBest = (values: number[]): number[] =>
        [...values].sort((a, b) => objective(a) - objective(b) || a - b);

    let flames = sortBest(positions);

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
            best: Math.round((flames[0] as number) * 100) / 100,
            bestObjective: Math.round(objective(flames[0] as number) * 1000) / 1000,
            iteration,
            evaluations,
            flames: flames.length,
            ...extra,
        },
    });

    yield frame(new Map(), `Seeded ${moths} moths in [0, 10].`, 0, { moths });
    step += 1;

    yield frame(
        new Map<number, EntityState>([[0, "sorted"]]),
        `Flames initialized from the moths; best is x = ${(flames[0] as number).toFixed(2)}.`,
        1,
    );
    step += 1;

    for (iteration = 1; iteration <= iterations; iteration += 1) {
        const flameCount = Math.max(
            1,
            Math.round(moths - (iteration * (moths - 1)) / iterations),
        );
        yield frame(
            new Map<number, EntityState>([[0, "sorted"]]),
            `Iteration ${iteration}: ${flameCount} flame(s) remain, so moths focus on the best ones.`,
            2,
            { flameCount },
        );
        step += 1;

        for (let i = 0; i < moths; i += 1) {
            const flameIndex = Math.min(i, flameCount - 1);
            const flame = flames[flameIndex] as number;
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [0, "sorted"],
                ]),
                `Moth #${i} targets flame #${flameIndex} at ${flame.toFixed(2)}.`,
                3,
                { moth: i, flame: flameIndex },
            );
            step += 1;

            const distance = Math.abs(flame - (positions[i] as number));
            const theta = rnd() * 2 - 1;
            yield frame(
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [0, "sorted"],
                ]),
                `Spiral radius D = ${distance.toFixed(3)} with θ = ${theta.toFixed(3)}.`,
                4,
                { moth: i, distance: Math.round(distance * 1000) / 1000 },
            );
            step += 1;

            const before = positions[i] as number;
            const candidate =
                distance * Math.exp(theta) * Math.cos(2 * Math.PI * theta) + flame;
            positions[i] = Math.max(low, Math.min(high, candidate));
            evaluations += 1;
            const improved = objective(positions[i] as number) < objective(before);
            yield frame(
                new Map<number, EntityState>([[i, improved ? "swapped" : "active"]]),
                `Moth #${i} flew from ${before.toFixed(2)} to ${(positions[i] as number).toFixed(2)}.`,
                5,
                { moth: i },
            );
            step += 1;
        }

        flames = sortBest([...flames, ...positions]).slice(0, moths);
        yield frame(
            new Map<number, EntityState>([[0, "sorted"]]),
            `Flames refreshed; best is x = ${(flames[0] as number).toFixed(2)}, f = ${objective(flames[0] as number).toFixed(3)}.`,
            6,
        );
        step += 1;

        yield frame(
            new Map<number, EntityState>([[0, "sorted"]]),
            `Iteration ${iteration} complete.`,
            7,
        );
        step += 1;
    }

    iteration = iterations;
    yield frame(
        new Map<number, EntityState>(positions.map((_, index) => [index, "sorted"])),
        `Finished after ${evaluations} evaluations; best is x = ${(flames[0] as number).toFixed(2)}, f = ${objective(flames[0] as number).toFixed(3)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Moths spiral around a light source. Early on there are many flames to circle, which spreads the swarm out; as the flame count shrinks, everyone spirals around the best few positions and the swarm tightens.",
        invariants: [
            "Every position stays inside the search interval after clamping.",
            "The flame set always contains the best position seen so far.",
            "The recorded best objective never increases.",
        ],
        correctness:
            "Each flame is a previously evaluated position, so keeping the best N of the union of flames and moths cannot lose the incumbent. The logarithmic spiral is a contraction toward its flame for θ near zero, and the shrinking flame count removes weaker attractors, so the sequence of best values converges on a local minimum of a unimodal function.",
        complexityRationale:
            "Updating all moths is O(moths), but re-sorting the combined flame and moth set each iteration costs O(moths log moths), repeated O(iterations). Two arrays of size moths hold the population and the flames.",
        uses: [
            "Continuous benchmark optimization and engineering design",
            "Hyperparameter search where a population of attractors helps",
            "Any black-box objective that can be evaluated many times",
        ],
        references: [
            "Mirjalili, Moth-Flame Optimization Algorithm: A Novel Nature-Inspired Heuristic Paradigm, Knowledge-Based Systems, 2015",
            "Mirjalili, Mirjalili, and Lewis, Grey Wolf Optimizer, Advances in Engineering Software, 2014",
        ],
        workedExample:
            "With a moth at 8 and the best flame at 3, D = 5. For θ = 0 the spiral gives 5 · 1 · 1 + 3 = 8, no move. For θ = 0.5 the cosine is negative and the moth lands left of the flame, so the spiral can cross to the other side instead of only shrinking.",
    },
    id: "moth-flame-optimization",
    name: "Moth-Flame Optimization",
    category: "searching",
    complexity: { time: "O(iterations · moths log moths)", space: "O(moths)" },
    defaultInput: { moths: 8, iterations: 24, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize N moths with random positions in [lo, hi]",
        "evaluate fitness; flames ← the N positions sorted from best to worst",
        "for iteration t: flameCount ← round(N - t·(N-1)/T)",
        "for each moth i: j ← min(i, flameCount-1) so extra moths wrap to the best flame",
        "D ← |flame[j] - moth[i]|; θ ← rand in [-1, 1]",
        "moth[i] ← clamp(D·e^θ·cos(2π·θ) + flame[j])",
        "evaluate every moth; merge with the flames and keep the best N as the new flames",
        "t ← t + 1; continue until the budget is spent",
        "done: return flame[0], the best position",
    ],
};

export default module;
