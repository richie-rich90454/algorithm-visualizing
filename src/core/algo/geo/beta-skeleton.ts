/**
 * beta-skeleton.ts - Lune-Based Beta Skeleton
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Connects two points u and v when the lune between them is empty. For
 * 1 <= beta <= 2 the lune is the intersection of two disks of radius
 * beta * |uv| / 2 whose centers sit on the line uv. At beta = 1 the lune is
 * the disk with diameter uv (the Gabriel graph) and at beta = 2 it is the
 * classic lune of the relative neighborhood graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for every pair and every third point
 *   Space: O(n) for the points and the kept edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes and kept pairs are edges.
 *   - The pair under test is YELLOW (comparing).
 *   - A point inside the lune turns RED (swapped); kept edges are BLUE (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [4, 0],
    [2, 1.6],
    [2, -1.6],
    [1, 0.8],
    [3, 0.8],
];

const DEFAULT_BETA = 1.5;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; beta?: number } | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point)
            : DEFAULT_POINTS;
    const beta =
        typeof task.beta === "number" && task.beta >= 1 && task.beta <= 2 ? task.beta : DEFAULT_BETA;
    const n = points.length;
    let step = 0;
    const kept: Array<[number, number]> = [];

    const node = (index: number, state: EntityState): VisualEntity => {
        const point = points[index] as Point;
        return {
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: point,
            state,
            x: point[0] * 50,
            y: -point[1] * 50,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1] },
        };
    };

    const edge = (i: number, j: number, state: EntityState): VisualEdge => ({
        id: `e-${Math.min(i, j)}-${Math.max(i, j)}`,
        sourceId: `p-${i}`,
        targetId: `p-${j}`,
        label: "",
        state,
        directed: false,
    });

    const keptEdges = (state: EntityState): VisualEdge[] =>
        kept.map(([i, j]) => edge(i, j, state));

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        edges: VisualEdge[] = [],
        meta: Record<string, number | string | string[] | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: points.map((_, index) => node(index, states.get(index) ?? "unvisited")),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { beta, points: points.map((point) => `${point[0]},${point[1]}`), ...meta },
    });

    yield frame(0, `Beta skeleton of ${n} point(s) with beta = ${beta}.`);

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const u = points[i] as Point;
            const v = points[j] as Point;
            const span = Math.hypot(v[0] - u[0], v[1] - u[1]);
            if (span < 1e-12) continue;
            const radius = (beta * span) / 2;
            const centerA: Point = [
                ((2 - beta) / 2) * u[0] + (beta / 2) * v[0],
                ((2 - beta) / 2) * u[1] + (beta / 2) * v[1],
            ];
            const centerB: Point = [
                (beta / 2) * u[0] + ((2 - beta) / 2) * v[0],
                (beta / 2) * u[1] + ((2 - beta) / 2) * v[1],
            ];
            yield frame(
                1,
                `Pair (${i}, ${j}): draw the lune of radius ${radius.toFixed(3)}.`,
                new Map([
                    [i, "comparing"],
                    [j, "comparing"],
                ]),
                keptEdges("path"),
                { pair: [i, j], radius },
            );
            let blocker = -1;
            for (let k = 0; k < n; k += 1) {
                if (k === i || k === j) continue;
                const w = points[k] as Point;
                const inA = (w[0] - centerA[0]) ** 2 + (w[1] - centerA[1]) ** 2 < radius ** 2 - 1e-9;
                const inB = (w[0] - centerB[0]) ** 2 + (w[1] - centerB[1]) ** 2 < radius ** 2 - 1e-9;
                if (inA && inB) {
                    blocker = k;
                    break;
                }
            }
            yield frame(
                2,
                blocker < 0
                    ? `No other point lies inside both disks of the lune.`
                    : `Point ${blocker} lies inside both disks of the lune.`,
                new Map([
                    [i, "comparing"],
                    [j, "comparing"],
                    ...(blocker >= 0 ? [[blocker, "swapped"] as [number, EntityState]] : []),
                ]),
                keptEdges("path"),
                { pair: [i, j], blocker },
            );
            if (blocker < 0) kept.push([i, j]);
            yield frame(
                3,
                blocker < 0
                    ? `Keep edge (${i}, ${j}); the lune is empty.`
                    : `Reject edge (${i}, ${j}); point ${blocker} blocks it.`,
                new Map([
                    [i, "active"],
                    [j, "active"],
                    ...(blocker >= 0 ? [[blocker, "swapped"] as [number, EntityState]] : []),
                ]),
                keptEdges("path"),
                { pair: [i, j], kept: kept.length },
            );
        }
    }

    yield frame(
        4,
        `Done: ${kept.length} edge(s) form the beta skeleton.`,
        new Map(points.map((_, index) => [index, "sorted" as EntityState])),
        keptEdges("sorted"),
        { edges: kept.map(([i, j]) => `${i}-${j}`) },
    );
}

const module: AlgorithmModule = {
    id: "beta-skeleton",
    name: "Beta Skeleton",
    category: "geometry",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, beta: DEFAULT_BETA },
    visualType: "point",
    run,
    pseudocode: [
        "read the point set and the parameter beta",
        "for each pair (u, v): draw the lune of radius beta·|uv|/2",
        "test every other point against both disks of the lune",
        "keep uv when no point lies inside the lune",
        "done: the kept edges form the beta skeleton",
    ],
    education: {
        intuition:
            "A proximity graph should connect two sites only when nothing sits between them. The beta skeleton makes between precise: it carves a lune out of two equal disks along the segment and keeps the edge when that lune is empty. Small beta gives a dense graph close to the Delaunay triangulation, while large beta prunes it down toward the relative neighborhood graph.",
        invariants: [
            "Every kept edge has an empty open lune.",
            "At beta = 1 the lune is the diametral disk, so the result is the Gabriel graph.",
            "At beta = 2 the lune is the intersection of the two radius-|uv| disks, so the result is the relative neighborhood graph.",
        ],
        correctness:
            "For a pair u, v the two disk centers lie on the line uv at distances beta·|uv|/2 from the endpoints, and each disk has radius beta·|uv|/2. A third point blocks the edge exactly when it belongs to both disks, that is, to the lune. Testing every third point therefore decides emptiness exactly, and keeping precisely the unblocked pairs produces the lune-based beta skeleton.",
        complexityRationale:
            "There are O(n^2) pairs and each one scans up to n other points with constant work per point, giving O(n^3) time. Only the point coordinates and the kept edge list are stored, so the extra space is O(n).",
        uses: [
            "Sparse proximity graphs for wireless network modeling",
            "Shape reconstruction from scattered samples",
            "Teaching the family that interpolates between Gabriel and relative neighborhood graphs",
        ],
        references: [
            "Kirkpatrick and Radke, A framework for computational morphology, Computational Geometry (1985)",
            "Jaromczyk and Toussaint, Relative neighborhood graphs and their relatives, Proceedings of the IEEE 80 (1992)",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 9",
        ],
        workedExample:
            "For points (0,0), (4,0), (2,1.6) with beta = 1.5 the lune on the first pair has radius 3 and centers (1,0) and (3,0). The point (2,1.6) is about 1.89 from each center, so it lies inside both disks and the edge is rejected. At beta = 2 the disks grow to radius 4 centered at the endpoints, and the same point is still inside, while a far-away point would no longer block the edge.",
    },
};

export default module;
