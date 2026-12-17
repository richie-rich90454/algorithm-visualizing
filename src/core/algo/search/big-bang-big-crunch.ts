/**
 * big-bang-big-crunch.ts – Big Bang-Big Crunch
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Big Bang-Big Crunch alternates two phases. The crunch computes a center of
 * mass for the population, weighting good points more heavily. The big bang
 * re-scatters every point around that center with a random offset bounded by a
 * radius. Shrinking the radius each cycle turns the initial exploration into
 * convergence. Here each point is a single real value:
 *
 *     minimize f(x) = (x - 3)^2 + 0.5   on [0, 10]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(cycles × population) objective evaluations
 *   Space: O(population) for the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one population point.
 *   - A point being re-scattered is YELLOW (comparing).
 *   - The current best point is GREEN (sorted).
 *   - The center of mass is reported in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LOW = 0;
const HIGH = 10;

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { cycles?: number; population?: number; seed?: number } | null) ?? {};
    const cycles = Math.max(1, Math.min(20, Math.floor(cfg.cycles ?? 12)));
    const population = Math.max(4, Math.min(8, Math.floor(cfg.population ?? 6)));
    const seed = Number.isInteger(cfg.seed) ? (cfg.seed as number) : 2026;
    const rnd = lcg(seed);

    const values = Array.from({ length: population }, () => LOW + rnd() * (HIGH - LOW));
    let radius = (HIGH - LOW) / 2;
    let center = values.reduce((sum, value) => sum + value, 0) / population;
    let step = 0;

    const clamp = (value: number): number => Math.max(LOW, Math.min(HIGH, value));

    const bestIndex = (): number => {
        let best = 0;
        for (let index = 1; index < values.length; index += 1) {
            if (objective(values[index] as number) < objective(values[best] as number)) {
                best = index;
            }
        }
        return best;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            best: Math.round((values[bestIndex()] as number) * 100) / 100,
            bestObjective: Math.round(objective(values[bestIndex()] as number) * 100) / 100,
            center: Math.round(center * 100) / 100,
            radius: Math.round(radius * 1000) / 1000,
            ...extra,
        },
    });

    yield frame(new Map(), "Initial population scattered across [0, 10].", 0, { population });
    step += 1;

    for (let cycle = 1; cycle <= cycles; cycle += 1) {
        const weights = values.map((value) => 1 / (1 + objective(value)));
        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        center =
            values.reduce((sum, value, index) => sum + value * (weights[index] as number), 0) /
            totalWeight;

        yield frame(
            new Map(),
            `Cycle ${cycle}: crunch to the weighted center ${center.toFixed(2)}.`,
            1,
            {
                cycle,
            },
        );
        step += 1;

        for (let index = 0; index < population; index += 1) {
            values[index] = clamp(center + radius * (rnd() * 2 - 1));
            yield frame(
                new Map([[index, "comparing"]]),
                `Big bang: point ${index} lands at ${(values[index] as number).toFixed(2)}.`,
                2,
                {
                    cycle,
                },
            );
            step += 1;
        }

        const best = bestIndex();
        yield frame(
            new Map([[best, "sorted"]]),
            `Evaluate: the best point is ${(values[best] as number).toFixed(2)}.`,
            3,
            {
                cycle,
            },
        );
        step += 1;

        radius *= 0.75;
        yield frame(new Map(), `Shrink the radius to ${radius.toFixed(3)}.`, 4, { cycle });
        step += 1;
    }

    yield frame(
        new Map(),
        radius < 0.05
            ? "Radius is negligible – the search has converged."
            : "Cycle budget exhausted; stop the search.",
        5,
        { cycles },
    );
    step += 1;

    const best = bestIndex();
    yield frame(
        new Map(
            values.map(
                (_, index) => [index, index === best ? "sorted" : "idle"] as [number, EntityState],
            ),
        ),
        `Done: best x = ${(values[best] as number).toFixed(3)} with f = ${objective(values[best] as number).toFixed(3)}.`,
        6,
        { bestObjective: Math.round(objective(values[best] as number) * 100) / 100 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture a cloud of points. The crunch pulls it into a single center of gravity, and the bang explodes it outward again. Repeating the pair lets the cloud explore widely at first and then settle as the explosion radius shrinks. Weighting the center by fitness makes the cloud drift toward promising regions instead of averaging blindly.",
        invariants: [
            "Every point stays inside [0, 10] after clamping.",
            "The radius is strictly decreasing across cycles.",
            "The center is a convex combination of the points, so it lies within their span.",
        ],
        correctness:
            "BBBC is a stochastic metaheuristic without an optimality guarantee. The center is a convex combination of the points, so it always lies inside their span, and every re-scattered point is clamped back into the feasible interval. As the radius tends to zero the population collapses onto the center, so the method terminates at a single point whose quality depends on where the center drifted.",
        complexityRationale:
            "Each cycle computes a weighted center and re-evaluates every point, which is O(population) work per cycle, for O(cycles × population) total. The population array is the only storage, so space is O(population).",
        uses: [
            "Continuous black-box optimization",
            "Initializing clusters before a local method",
            "Teaching the explore-then-exploit pattern",
        ],
        references: [
            "Erol and Eksin, A New Optimization Method: Big Bang-Big Crunch, Advances in Engineering Software, 2006",
            "Genç, Eksin, and Erol, Big Bang-Big Crunch Optimization Algorithm Hybridized with Local Directions",
        ],
        workedExample:
            "With points [1, 4, 6] the objectives are 4.5, 1.5, 9.5, so weights favor 4. The center lands near 3.5; a bang with radius 2 scatters the points into [1.8, 5.2, 3.1], and the best of those becomes the new incumbent. Halving the radius next cycle tightens the cloud around the center.",
    },
    id: "big-bang-big-crunch",
    name: "Big Bang-Big Crunch",
    category: "searching",
    complexity: { time: "O(cycles × population)", space: "O(population)" },
    defaultInput: { cycles: 12, population: 6, seed: 2026 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter an initial population at random",
        "big crunch: compute the weighted center of mass",
        "big bang: re-scatter each point around the center with radius r",
        "evaluate the new points and remember the best",
        "shrink the radius each cycle",
        "repeat until the radius is tiny or the cycle budget runs out",
        "done: report the best point found",
    ],
};

export default module;
