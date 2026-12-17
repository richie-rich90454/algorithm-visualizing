/**
 * grasshopper-optimization.ts – Grasshopper Optimization Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A swarm of grasshoppers moves on a line. Each one feels a social force from
 * every other one: short distances push neighbors apart, longer distances pull
 * them together. The forces are summed, scaled by a comfort zone c that
 * shrinks every iteration, and added to the position of the best grasshopper
 * found so far. Early on c is large, so the swarm explores; later c is tiny, so
 * the swarm collapses onto the best target.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · grasshoppers²)
 *   Space: O(grasshoppers)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the objective at every integer position of the domain.
 *   - Grasshopper positions are YELLOW (comparing).
 *   - The best target is GREEN (sorted).
 *   - The swarm after a move is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The best target is monotone: it only changes to a strictly better value.
 *   - Every position is clamped to the bounded domain after each move.
 *   - Randomness is seeded, so the whole run replays identically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of integer positions in the search domain. */
const SIZE = 30;

/** Multimodal objective on the integer domain. */
function objective(x: number): number {
    return (x - 8) * (x - 8) + 5 * Math.cos(x * 0.7) + 0.1 * x;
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

/**
 * The Grasshopper Optimization generator.
 *
 * @param input Options: grasshoppers, iterations and seed.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { grasshoppers?: number; iterations?: number; seed?: number } | null) ?? {};
    const count = Math.max(3, Math.min(10, Math.floor(task.grasshoppers ?? 6)));
    const iterations = Math.max(1, Math.min(40, Math.floor(task.iterations ?? 20)));
    const rand = makeRng(task.seed ?? 2024);

    let positions = Array.from({ length: count }, () => rand() * (SIZE - 1));
    let bestPosition = positions[0] ?? 0;
    let bestValue = objective(bestPosition);
    let step = 0;
    let evaluations = count;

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
                best: bestPosition,
                bestValue,
                evaluations,
                positions: positions.map((p) => Number(p.toFixed(3))),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const occupancy = (extraBest = true): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const position of positions) {
            states.set(Math.round(clamp(position)), "comparing");
        }
        if (extraBest) {
            states.set(Math.round(bestPosition), "sorted");
        }
        return states;
    };

    yield emit(
        `Scattered ${count} grasshoppers across the domain (seed ${task.seed ?? 2024}).`,
        0,
        occupancy(),
    );

    // Evaluate every grasshopper and record the best target.
    for (const position of positions) {
        const value = objective(position);
        if (value < bestValue) {
            bestValue = value;
            bestPosition = position;
        }
    }
    yield emit(`Evaluated the swarm; best value is ${bestValue.toFixed(3)}.`, 1, occupancy());
    yield emit(`Target locked at position ${bestPosition.toFixed(3)}.`, 2, occupancy());

    const cmax = 1;
    const cmin = 0.00004;
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const c = cmax - ((cmax - cmin) * iteration) / iterations;
        yield emit(
            `Iteration ${iteration + 1}: comfort zone shrinks to c = ${c.toFixed(5)}.`,
            3,
            occupancy(),
            {
                iteration,
                c,
            },
        );

        // Sum the social kernel s(r) = f·exp(-r/l) - exp(-r) over the others.
        const forces: number[] = [];
        for (let i = 0; i < count; i += 1) {
            const xi = positions[i] ?? 0;
            let social = 0;
            for (let j = 0; j < count; j += 1) {
                if (i === j) {
                    continue;
                }
                const xj = positions[j] ?? 0;
                const distance = Math.abs(xj - xi);
                if (distance > 1e-9) {
                    const kernel = 0.5 * Math.exp(-distance / 1.5) - Math.exp(-distance);
                    social += (kernel * (xj - xi)) / distance;
                }
            }
            forces.push(social);
        }
        yield emit(
            `Social forces summed: [${forces.map((value) => value.toFixed(3)).join(", ")}].`,
            4,
            occupancy(),
            { iteration, forces: forces.map((value) => Number(value.toFixed(4))) },
        );

        // Move toward the target plus the scaled social force.
        positions = positions.map((_, index) => c * (forces[index] ?? 0) + bestPosition);
        yield emit(
            `Moved toward the target with the scaled force; best is still ${bestPosition.toFixed(3)}.`,
            5,
            occupancy(),
            { iteration },
        );

        // Clamp back into the bounded domain.
        positions = positions.map((position) => clamp(position));
        yield emit(`Clamped every grasshopper to [0, ${SIZE - 1}].`, 6, occupancy(), { iteration });

        // Re-evaluate and update the target if the move improved it.
        for (const position of positions) {
            evaluations += 1;
            const value = objective(position);
            if (value < bestValue) {
                bestValue = value;
                bestPosition = position;
            }
        }
    }

    const finalStates = new Map<number, EntityState>(
        Array.from({ length: SIZE }, (_, index) => [
            index,
            index === Math.round(bestPosition) ? "sorted" : "idle",
        ]),
    );
    yield emit(
        `Done: best position ${bestPosition.toFixed(3)} with objective ${bestValue.toFixed(4)} after ${evaluations} evaluations.`,
        7,
        finalStates,
        { converged: true },
    );
}

/** The Grasshopper Optimization module, registered with the engine. */
const module: AlgorithmModule = {
    id: "grasshopper-optimization",
    name: "Grasshopper Optimization Algorithm",
    category: "searching",
    complexity: { time: "O(iterations · n²)", space: "O(n)" },
    defaultInput: { grasshoppers: 6, iterations: 20, seed: 2024 },
    visualType: "array",
    run,
    pseudocode: [
        "scatter the grasshoppers at seeded random positions",
        "evaluate the objective at every grasshopper",
        "record the best position as the target",
        "shrink the comfort zone c each iteration",
        "sum the social forces from the other grasshoppers",
        "move toward the target plus the scaled social force",
        "clamp every position to the domain",
        "done: report the best position found",
    ],
    education: {
        intuition:
            "Grasshoppers in a swarm both repel and attract each other depending on distance. Modeling that with a single kernel gives a balance: close neighbors spread out to explore, distant ones pull together to exploit. A shrinking comfort zone turns the same update from exploration into refinement around the best target.",
        invariants: [
            "Every position stays inside the closed domain after clamping.",
            "The best target never gets worse, because it is replaced only by a strictly smaller objective.",
            "The comfort zone c is nonincreasing over the iterations.",
        ],
        correctness:
            "There is no exact optimality claim: this is a heuristic. What can be argued is monotonicity of the target (it updates only on strict improvement, so bestValue is nonincreasing), feasibility (clamping projects every candidate onto the domain), and termination (a fixed iteration count). The kernel is positive at long range and negative at short range, which is what drives the observed spread-then-collapse behavior.",
        complexityRationale:
            "Each iteration sums a kernel over all ordered pairs, which is O(n²) for n grasshoppers, over a fixed iteration budget, so O(iterations·n²) time. Only the positions, forces and the single best target are stored, O(n) space.",
        uses: [
            "Continuous and discrete black-box optimization",
            "Feature selection and parameter tuning",
            "Teaching swarm metaheuristics next to PSO and Grey Wolf",
        ],
        references: [
            "Saremi, Mirjalili and Lewis, Grasshopper Optimization Algorithm: Theory and Application, Advances in Engineering Software, 2017",
            "Mirjalili, Evolutionary Algorithms and Neural Networks, Springer, 2019",
        ],
        workedExample:
            "Six grasshoppers start at scattered positions. Two of them sit very close, so their kernel is negative and they separate. A distant grasshopper feels a positive kernel and drifts toward the group. The target is the best-evaluated position. As c drops from 1 toward 0, the social term fades and every grasshopper is pulled onto the target, finishing at the best position found.",
    },
};

export default module;
