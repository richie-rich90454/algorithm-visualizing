/**
 * sphere-of-influence-graph.ts - Sphere of Influence Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Around each point draw a sphere whose radius is the distance to that point's
 * nearest neighbor. Two points are connected when their spheres overlap, that
 * is when the center distance is at most the sum of the two radii. The result
 * is a proximity graph used to model regions that are closer to a site than to
 * any other site's influence boundary.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - nearest neighbor and every pair
 *   Space: O(n + e) for the radii and the edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes and overlapping spheres give edges.
 *   - The pair being tested is YELLOW; accepted edges are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [2, 0],
    [10, 0],
    [12, 0],
    [5, 5],
];

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[] } | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point)
            : DEFAULT_POINTS;
    const n = points.length;
    const radii = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    const neighbors = new Array<number>(n).fill(-1);
    const accepted = new Set<string>();
    let step = 0;

    const makeNodes = (states: Map<number, EntityState>): VisualEntity[] =>
        points.map((point, index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: `${index}`,
            value: point,
            state: states.get(index) ?? (neighbors[index] !== undefined && neighbors[index]! >= 0 ? "visited" : "unvisited"),
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1], radius: radii[index] ?? 0 },
        }));

    const edge = (a: number, b: number, state: EntityState): VisualEdge => ({
        id: `edge-${Math.min(a, b)}-${Math.max(a, b)}`,
        sourceId: `p-${a}`,
        targetId: `p-${b}`,
        label: "",
        state,
        directed: false,
    });

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extraEdges: VisualEdge[] = [],
        meta: Record<string, number | string | string[] | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(states),
        edges: [...[...accepted].map((key) => {
            const [a, b] = key.split("-").map(Number) as [number, number];
            return edge(a, b, "sorted");
        }), ...extraEdges],
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { points: points.map((point) => `${point[0]},${point[1]}`), ...meta },
    });

    yield frame(0, `Sphere-of-influence graph of ${n} point(s).`);

    for (let i = 0; i < n; i += 1) {
        let best = Number.POSITIVE_INFINITY;
        let bestIndex = -1;
        for (let j = 0; j < n; j += 1) {
            if (i === j) continue;
            const d = distance(points[i] as Point, points[j] as Point);
            if (d < best) {
                best = d;
                bestIndex = j;
            }
        }
        radii[i] = best;
        neighbors[i] = bestIndex;
        yield frame(
            1,
            `Point ${i} has nearest neighbor ${bestIndex} at distance ${best.toFixed(2)}, so its radius is ${best.toFixed(2)}.`,
            new Map([
                [i, "active"],
                [bestIndex, "comparing"],
            ]),
            [],
            { index: i, radius: best },
        );
    }

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            yield frame(
                2,
                `Test pair ${i}, ${j}.`,
                new Map([
                    [i, "active"],
                    [j, "comparing"],
                ]),
                [edge(i, j, "comparing")],
                { i, j },
            );
            const d = distance(points[i] as Point, points[j] as Point);
            yield frame(
                3,
                `Center distance d(${i}, ${j}) = ${d.toFixed(2)}.`,
                new Map([
                    [i, "active"],
                    [j, "comparing"],
                ]),
                [edge(i, j, "comparing")],
                { i, j, distance: d },
            );
            const reach = (radii[i] ?? 0) + (radii[j] ?? 0);
            const intersects = d < reach - 1e-9;
            yield frame(
                4,
                `Compare ${d.toFixed(2)} with r${i} + r${j} = ${reach.toFixed(2)}: ${intersects ? "overlap" : "separate"}.`,
                new Map([
                    [i, intersects ? "active" : "unvisited"],
                    [j, intersects ? "active" : "unvisited"],
                ]),
                [edge(i, j, intersects ? "path" : "unvisited")],
                { i, j, reach, intersects },
            );
            if (intersects) {
                accepted.add(`${i}-${j}`);
                yield frame(
                    5,
                    `Add edge ${i}-${j} to the sphere-of-influence graph.`,
                    new Map([
                        [i, "active"],
                        [j, "active"],
                    ]),
                    [edge(i, j, "sorted")],
                    { i, j, edges: accepted.size },
                );
            }
        }
    }

    yield frame(
        6,
        `Done: ${accepted.size} edge(s) in the sphere-of-influence graph.`,
        new Map(points.map((_, index) => [index, "sorted" as EntityState])),
        [],
        { edges: [...accepted] },
    );
}

const module: AlgorithmModule = {
    id: "sphere-of-influence-graph",
    name: "Sphere of Influence Graph",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n + e)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "point",
    run,
    pseudocode: [
        "read the point set",
        "for every point, find its nearest neighbor distance, the radius of its sphere",
        "for every pair of points i < j",
        "measure the distance between the centers",
        "if the distance is smaller than the sum of the radii, the spheres intersect",
        "add an edge for every intersecting pair",
        "done: the sphere-of-influence graph",
    ],
    education: {
        intuition:
            "Each point claims the disk reaching its nearest neighbor, so no disk contains another point. Two claims overlap exactly when the points are close relative to how crowded each one is. That makes the graph adaptive: dense clusters produce short radii and local edges, while isolated points reach farther.",
        invariants: [
            "The radius at point i is the distance to its nearest other point.",
            "Every pair is tested once because i < j is enforced.",
            "An accepted edge satisfies center distance <= radius(i) + radius(j).",
        ],
        correctness:
            "The edge rule is a direct geometric definition, so enumerating every unordered pair and testing it produces exactly the graph. The nearest-neighbor radius is computed by an exhaustive minimum, which is exact. No pair is missed because the double loop covers all i < j, and no pair is added twice because the set is keyed by the ordered pair.",
        complexityRationale:
            "Finding each radius scans n points, and the pair loop scans n(n-1)/2 pairs, so both phases are O(n^2). Radii use O(n) and edges O(e), for O(n + e) total.",
        uses: [
            "Proximity modeling for wireless and sensor networks",
            "Shape and pattern analysis in computational geometry",
            "Building sparse graphs for clustering and nearest-neighbor search",
        ],
        references: [
            "Toussaint, A graph-theoretic primal sketch, in Computational Morphology (1988)",
            "Jaromczyk and Toussaint, Relative neighborhood graphs and their relatives, Proceedings of the IEEE 80 (1992)",
        ],
        workedExample:
            "For points at 0, 2, 10, 12 on a line, each of the first two has radius 2 and each of the last two has radius 2, so 0-2 and 10-12 are separate components. A point at 5 has radius about 5.83 to the nearest of them and connects to several, because its sphere is large compared with the tight pairs.",
    },
};

export default module;
