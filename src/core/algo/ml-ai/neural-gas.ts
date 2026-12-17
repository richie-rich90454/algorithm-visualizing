/**
 * neural-gas.ts - Neural Gas Competitive Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neural gas adapts a small set of prototype vectors to a data distribution.
 * For each presented input every prototype is ranked by distance, and each one
 * moves toward the input by an amount that decays with its rank. Because the
 * neighborhood is defined by rank rather than by a fixed grid, the prototypes
 * arrange themselves along the data manifold instead of a lattice. The
 * learning rate and the rank sharpness both decay over time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (m log m + m * d)) for m prototypes in d dimensions
 *   Space: O(m * d) for prototypes plus O(m) ranks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Data points are nodes at their coordinates.
 *   - Prototypes are drawn as pivots and the presented input is highlighted.
 *   - Meta records the distances, ranks, rank factors, and decayed rates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface NeuralGasInput {
    points?: Point[];
    prototypes?: number;
    iterations?: number;
    seed?: number;
}

const DEFAULT_POINTS: Point[] = [
    [-2, -1.4],
    [-1.6, -0.8],
    [-1.1, -1.9],
    [-0.7, -0.6],
    [0.4, 0.9],
    [0.9, 1.5],
    [1.4, 0.8],
    [1.8, 1.7],
];

function nextRandom(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function euclidean(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function makeEntities(
    points: Point[],
    prototypes: Point[],
    input: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map(([x, y], index) => {
        let state: EntityState = "unvisited";
        if (index === input && !done) {
            state = "comparing";
        }
        return {
            id: `data-${index}`,
            type: "node" as const,
            label: `d${index}`,
            value: [x, y],
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, role: "data", x, y },
        };
    });
    prototypes.forEach(([x, y], index) => {
        entities.push({
            id: `proto-${index}`,
            type: "node" as const,
            label: `p${index}`,
            value: [x, y],
            state: done ? "sorted" : "pivot",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, role: "prototype", x, y },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NeuralGasInput | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : DEFAULT_POINTS;
    const points: Point[] = raw.map((value) => [Number(value[0]) || 0, Number(value[1]) || 0]);
    const n = points.length;
    const m = Math.max(1, Math.min(Math.floor(Number(task.prototypes ?? 3)) || 3, Math.max(1, n)));
    const iterations = Math.max(1, Math.floor(Number(task.iterations ?? 18)) || 18);
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 31)) || 31);

    const prototypes: Point[] = points.slice(0, m).map(([x, y]) => [x, y]);
    const random = { s: seed >>> 0 };
    let epsilon = 0.5;
    let lambda = 2;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        inputIndex: number,
        done: boolean,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(points, prototypes, inputIndex, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                prototypes: m,
                points: n,
                epsilon,
                lambda,
                prototypesFlat: prototypes.flat(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Neural gas with ${m} prototypes over ${n} points, seed ${seed}.`, -1, false);

    if (n === 0) {
        return;
    }

    for (let t = 0; t < iterations; t += 1) {
        const inputIndex = Math.min(n - 1, Math.floor(nextRandom(random) * n));
        const x = points[inputIndex]!;
        yield emit(1, `Iteration ${t + 1}: presenting point ${inputIndex}.`, inputIndex, false);

        const distances = prototypes.map((prototype) => euclidean(prototype, x));
        yield emit(
            1,
            `Prototype distances: ${distances.map((value) => value.toFixed(3)).join(", ")}.`,
            inputIndex,
            false,
            { distances },
        );

        const ranks = distances
            .map((distance, index) => ({ index, distance }))
            .sort((a, b) =>
                a.distance !== b.distance ? a.distance - b.distance : a.index - b.index,
            )
            .map((entry) => entry.index);
        yield emit(1, `Ranks from nearest to farthest: ${ranks.join(", ")}.`, inputIndex, false, {
            ranks,
        });

        const rankOf = new Array<number>(m).fill(0);
        ranks.forEach((prototype, rank) => {
            rankOf[prototype] = rank;
        });
        const factors = rankOf.map((rank) => Math.exp(-rank / lambda));
        yield emit(
            2,
            `Rank factors at lambda ${lambda.toFixed(4)}: ${factors.map((value) => value.toFixed(4)).join(", ")}.`,
            inputIndex,
            false,
            { factors },
        );

        for (let p = 0; p < m; p += 1) {
            const prototype = prototypes[p]!;
            const rate = epsilon * (factors[p] ?? 0);
            prototypes[p] = [
                prototype[0] + rate * (x[0] - prototype[0]),
                prototype[1] + rate * (x[1] - prototype[1]),
            ];
        }
        yield emit(
            2,
            `Moved every prototype toward point ${inputIndex} by epsilon times its rank factor.`,
            inputIndex,
            false,
        );

        epsilon *= 0.95;
        lambda *= 0.9;
        yield emit(
            3,
            `Decayed the learning rate to ${epsilon.toFixed(4)} and lambda to ${lambda.toFixed(4)}.`,
            inputIndex,
            false,
        );
    }

    const quantizationError = points.reduce(
        (total, point) =>
            total + Math.min(...prototypes.map((prototype) => euclidean(point, prototype))),
        0,
    );
    yield emit(
        4,
        `Done: ${m} ordered prototypes with total quantization error ${quantizationError.toFixed(4)}.`,
        -1,
        true,
        { quantizationError },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Self-organizing maps force prototypes onto a fixed grid, which can bend a simple data set into an artificial shape. Neural gas drops the grid: when an input arrives, every prototype is ranked by distance and each moves toward the input in proportion to exp(-rank / lambda). The nearest prototype moves almost fully, distant ones barely move, and shrinking lambda over time turns the broad pull into a sharp local fit.",
        invariants: [
            "Every prototype is ranked exactly once per iteration, with ties broken by index.",
            "The rank factor is one for the nearest prototype and decreases monotonically with rank.",
            "Learning rate and rank sharpness are positive and strictly decrease every iteration.",
            "Each prototype move is a convex step toward the presented input, so no prototype leaves the convex hull of its start and the data.",
        ],
        correctness:
            "The update is a stochastic approximation of a cost that weights each prototype by its rank with respect to an input. Because the rank factor is a decreasing function of distance rank and the learning rate satisfies the usual Robbins-Monro decay, the prototypes converge to a quantized representation of the input density. Ranking rather than using a grid neighborhood makes the ordering of prototypes follow the data manifold, which is the defining property of the neural gas algorithm.",
        complexityRationale:
            "One iteration sorts m distances, O(m log m), and then updates m vectors of dimension d, O(m * d). Over T iterations this is O(T * (m log m + m * d)) time, while only the m prototypes and their ranks are stored, O(m * d) space.",
        uses: [
            "Vector quantization and codebook design",
            "Topological data analysis of high-dimensional samples",
            "Compressing embeddings into a small prototype set",
        ],
        references: [
            "Martinetz and Schulten, A Neural-Gas Network Learns Topologies, NeurIPS 1991",
            "Kohonen, The Self-Organizing Map, Proceedings of the IEEE 1990",
        ],
        workedExample:
            "Three prototypes and two clusters of points. The first input comes from the left cluster, so the prototypes are ranked and the closest one jumps almost all the way toward it while the other two shift slightly. Repeated inputs from both clusters spread the prototypes across them, and as lambda shrinks each prototype settles into one local region instead of drifting between clusters.",
    },
    id: "neural-gas",
    name: "Neural Gas",
    category: "ml-ai",
    complexity: { time: "O(iterations * (m log m + m * d))", space: "O(m * d)" },
    defaultInput: { points: DEFAULT_POINTS, prototypes: 3, iterations: 18, seed: 31 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize prototypes, learning rate epsilon, and rank sharpness lambda",
        "present an input and compute distances, ranks, and rank factors",
        "move each prototype toward the input by epsilon times its rank factor",
        "decay epsilon and lambda",
        "done: report the ordered prototypes",
    ],
};

export default module;
