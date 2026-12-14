/**
 * multi-verse-optimizer.ts – Multi-Verse Optimizer
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The optimizer treats candidate solutions as universes and their objective
 * values as inflation rates. White holes tend to send objects into the universe
 * with the lowest inflation, black holes pull objects in, and wormholes move
 * objects to arbitrary places. In code, a wormhole existence probability (WEP)
 * decides whether a coordinate moves at all, and a travelling distance rate
 * (TDR) decides how far it jumps: half the time toward the best universe, half
 * the time toward a random one. Both rates grow with the iteration count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · universes · log universes)
 *   Space: O(universes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective over every integer position of the domain.
 *   - Universes are YELLOW (comparing), the best universe is GREEN (sorted),
 *     and the coordinate being teleported is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best objective is nonincreasing.
 *   - WEP and TDR both lie in [0, 1] and grow monotonically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SIZE = 30;

/** Multimodal objective on the integer domain. */
function objective(x: number): number {
    return (x - 11) * (x - 11) + 6 * Math.sin(x * 0.8) + 0.2 * x;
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
        value: objective(index),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, objective: objective(index) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { universes?: number; iterations?: number; seed?: number } | null) ?? {};
    const universeCount = Math.max(3, Math.min(16, Math.floor(task.universes ?? 8)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 4242);

    let universes = Array.from({ length: universeCount }, () => Math.floor(rand() * SIZE));
    let best = universes.reduce((a, b) => (objective(b) < objective(a) ? b : a));
    let wep = 0.2;
    let tdr = 0.1;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (const point of universes) {
            states.set(point, "comparing");
        }
        states.set(best, "sorted");
        if (typeof extra["target"] === "number") {
            states.set(extra["target"] as number, "highlight");
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                best,
                bestFitness: objective(best),
                population: [...universes],
                iteration: 0,
                wep,
                tdr,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Initial universes: ${universes.join(", ")}.`, 0);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        universes.sort((a, b) => objective(a) - objective(b));
        if (objective(universes[0]!) < objective(best)) {
            best = universes[0]!;
        }
        yield emit(`Iteration ${iteration + 1}: sorted universes; best is ${best}.`, 1, {
            iteration: iteration + 1,
        });

        wep = 0.2 + 0.8 * (iteration / iterations);
        tdr = 0.1 + 0.9 * (iteration / iterations);
        yield emit(`Wormhole probability ${wep.toFixed(3)}, travel rate ${tdr.toFixed(3)}.`, 2, {
            iteration: iteration + 1,
        });

        const span = SIZE - 1;
        for (let i = 0; i < universeCount; i += 1) {
            if (rand() >= wep) {
                continue;
            }
            const offset = Math.round(tdr * (span * rand() - span / 2));
            if (rand() < 0.5) {
                universes[i] = clamp(best + offset);
                yield emit(`Universe ${i} opens a wormhole toward the best at ${best}.`, 3, {
                    iteration: iteration + 1,
                    target: universes[i],
                });
            } else {
                const other = universes[Math.floor(rand() * universeCount)]!;
                universes[i] = clamp(other + offset);
                yield emit(`Universe ${i} teleports near universe ${other}.`, 4, {
                    iteration: iteration + 1,
                    target: universes[i],
                });
            }
            yield emit(`Universe ${i} lands at ${universes[i]} and is evaluated.`, 5, {
                iteration: iteration + 1,
                target: universes[i],
                fitness: objective(universes[i]!),
            });
            if (objective(universes[i]!) < objective(best)) {
                best = universes[i]!;
                yield emit(`New best universe at ${best}.`, 6, {
                    iteration: iteration + 1,
                    target: best,
                });
            }
        }
    }

    yield emit(`Done: best universe ${best} with objective ${objective(best).toFixed(6)}.`, 7, {
        iteration: iterations,
    });
}

const module: AlgorithmModule = {
    id: "multi-verse-optimizer",
    name: "Multi-Verse Optimizer",
    category: "searching",
    complexity: { time: "O(t · n log n)", space: "O(n)" },
    defaultInput: { universes: 8, iterations: 20, seed: 4242 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter a population of universes at random positions",
        "evaluate and sort the universes by inflation rate",
        "update the wormhole probability and travel distance rate",
        "with some probability move a coordinate toward the best universe",
        "otherwise teleport it near a random universe",
        "clamp the coordinate and evaluate the universe",
        "update the best universe when a better one appears",
        "done: report the best universe",
    ],
    education: {
        intuition:
            "Cosmology is only the metaphor. The useful idea is a two-scale move: a coordinate either jumps toward the best solution found so far, or it jumps toward some other solution, with a jump length that grows over time. Early rounds therefore mix broadly, while late rounds make finer moves near good solutions. The probability of moving at all also rises, so the population gradually focuses.",
        invariants: [
            "The best universe is the lowest inflation ever evaluated.",
            "Every universe remains an integer inside the domain.",
            "WEP and TDR are monotone nondecreasing and bounded by 1.",
        ],
        correctness:
            "Every teleport lands at a clamped integer position that is evaluated before it can become the best, so the recorded answer is always attainable. The best is replaced only on a strict improvement, which makes its inflation nonincreasing. The loop count is finite, so the generator terminates. The method is a heuristic without a global-optimality guarantee; the growing travel rate is what drives convergence in practice.",
        complexityRationale:
            "Each iteration sorts n universes in O(n log n) and then performs constant work for each wormhole move, so the time is O(t · n log n). Only the universe array and a few scalars are stored, which is O(n) space.",
        uses: [
            "Continuous benchmark optimization",
            "Engineering design problems with expensive objectives",
            "Feature selection",
            "Hyperparameter search",
        ],
        references: [
            "Mirjalili, Mirjalili, and Hatamlou, Multi-Verse Optimizer: A Nature-Inspired Algorithm for Global Optimization, Neural Computing and Applications, 2016",
            "Sörensen, Metaheuristics: The Metaphor Exposed, International Transactions in Operational Research, 2015",
        ],
        workedExample:
            "With eight universes spread from 2 to 27 and the best at 13, a wormhole might target a random universe at 22. With TDR around 0.5 the offset can be ±7, so the coordinate lands near 15 or 29 (clamped to 29). As TDR approaches 1 the offsets cover the whole span, but the half that aims at the best keeps refining the neighborhood of 13.",
    },
};

export default module;
