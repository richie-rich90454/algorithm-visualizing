/**
 * cech-complex.ts - Cech Complex of a Point Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Places a closed ball of radius r around every point. A pair of points forms
 * an edge when their balls overlap, and a triple forms a triangle when the
 * three balls share at least one common point. The result is the Cech complex,
 * the nerve of the ball cover.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for every pair and every triple
 *   Space: O(n^2) for the edges and triangles that are kept
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes; overlapping balls become edges.
 *   - The pair or triple under test is YELLOW (comparing / active).
 *   - Triangles that survive are BLUE (path) and the finished complex is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [4, 0],
    [4, 3],
    [0, 3],
    [2, 1.5],
    [1.2, 2.2],
];

const DEFAULT_RADIUS = 1.6;

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function cross(origin: Point, a: Point, b: Point): number {
    return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

/** Radius of the smallest enclosing circle of two or three points. */
function minEnclosingRadius(points: Point[]): number {
    if (points.length < 2) return 0;
    if (points.length === 2) return distance(points[0] as Point, points[1] as Point) / 2;
    const a = points[0] as Point;
    const b = points[1] as Point;
    const c = points[2] as Point;
    const ab = distance(a, b);
    const bc = distance(b, c);
    const ca = distance(c, a);
    const longest = Math.max(ab, bc, ca);
    const sumOfSquares = ab * ab + bc * bc + ca * ca;
    // A right or obtuse triangle is covered by the circle on its longest side.
    if (2 * longest * longest >= sumOfSquares) return longest / 2;
    const area = Math.abs(cross(a, b, c)) / 2;
    if (area < 1e-12) return longest / 2;
    return (ab * bc * ca) / (4 * area);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; radius?: number } | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point)
            : DEFAULT_POINTS;
    const radius =
        typeof task.radius === "number" && task.radius > 0 ? task.radius : DEFAULT_RADIUS;
    const n = points.length;
    let step = 0;
    const edgeKeys = new Set<string>();
    const triangles: string[] = [];

    const pairKey = (i: number, j: number): string => `${Math.min(i, j)}-${Math.max(i, j)}`;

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
        id: `e-${pairKey(i, j)}`,
        sourceId: `p-${i}`,
        targetId: `p-${j}`,
        label: "",
        state,
        directed: false,
    });

    const edgesFrom = (state: EntityState): VisualEdge[] =>
        [...edgeKeys].map((key) => {
            const [i, j] = key.split("-").map(Number) as [number, number];
            return edge(i, j, state);
        });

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
        meta: { points: points.map((point) => `${point[0]},${point[1]}`), radius, ...meta },
    });

    yield frame(0, `Cech complex of ${n} point(s) with ball radius ${radius}.`);

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const span = distance(points[i] as Point, points[j] as Point);
            yield frame(
                1,
                `Pair (${i}, ${j}) spans ${span.toFixed(3)}; the balls meet when the span is at most ${(2 * radius).toFixed(3)}.`,
                new Map([
                    [i, "comparing"],
                    [j, "comparing"],
                ]),
                edgesFrom("idle"),
                { pair: [i, j], span },
            );
            if (span <= 2 * radius + 1e-9) edgeKeys.add(pairKey(i, j));
        }
    }

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            for (let k = j + 1; k < n; k += 1) {
                const enclosing = minEnclosingRadius([
                    points[i] as Point,
                    points[j] as Point,
                    points[k] as Point,
                ]);
                yield frame(
                    2,
                    `Triple (${i}, ${j}, ${k}) is enclosed by a circle of radius ${enclosing.toFixed(3)}.`,
                    new Map([
                        [i, "active"],
                        [j, "active"],
                        [k, "active"],
                    ]),
                    edgesFrom("idle"),
                    { triple: [i, j, k], enclosing },
                );
                if (enclosing <= radius + 1e-9) {
                    const key = `${i}-${j}-${k}`;
                    triangles.push(key);
                    edgeKeys.add(pairKey(i, j));
                    edgeKeys.add(pairKey(j, k));
                    edgeKeys.add(pairKey(i, k));
                    const inside = new Set([pairKey(i, j), pairKey(j, k), pairKey(i, k)]);
                    yield frame(
                        3,
                        `Radius ${enclosing.toFixed(3)} fits inside r, so triangle (${i}, ${j}, ${k}) joins the complex.`,
                        new Map([
                            [i, "sorted"],
                            [j, "sorted"],
                            [k, "sorted"],
                        ]),
                        [...edgeKeys].map((pair) => {
                            const [a, b] = pair.split("-").map(Number) as [number, number];
                            return edge(a, b, inside.has(pair) ? "path" : "idle");
                        }),
                        { triple: [i, j, k], enclosing },
                    );
                }
            }
        }
    }

    yield frame(
        4,
        `Done: ${edgeKeys.size} edge(s) and ${triangles.length} triangle(s) in the Cech complex.`,
        new Map(points.map((_, index) => [index, "sorted" as EntityState])),
        edgesFrom("sorted"),
        { edges: [...edgeKeys], triangles },
    );
}

const module: AlgorithmModule = {
    id: "cech-complex",
    name: "Cech Complex",
    category: "geometry",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { points: DEFAULT_POINTS, radius: DEFAULT_RADIUS },
    visualType: "point",
    run,
    pseudocode: [
        "read the point set and the ball radius r",
        "for each pair (u, v): add edge uv when dist(u, v) ≤ 2r",
        "for each triple (u, v, w): compute its smallest enclosing circle",
        "add the triangle when that circle has radius ≤ r",
        "done: the complex of every simplex whose balls share a point",
    ],
    education: {
        intuition:
            "Grow a ball of the same radius around every point. Two balls touch exactly when the points are close enough, and three balls overlap exactly when some single location is within r of all three. Recording which groups overlap builds a simplicial complex directly from the geometry.",
        invariants: [
            "An edge uv is present exactly when the two balls of radius r intersect.",
            "A triangle uvw is present exactly when its smallest enclosing circle has radius at most r.",
            "Every triangle that is kept also keeps its three boundary edges.",
        ],
        correctness:
            "The balls around u and v intersect iff the distance between the centers is at most 2r. For three balls, a common point exists iff the smallest circle enclosing the three centers has radius at most r, because that circle is the tightest placement of a point within r of all three. The kept pairs and triples are therefore exactly the simplices of the nerve, which is the Cech complex by definition.",
        complexityRationale:
            "There are O(n^2) pairs and O(n^3) triples, and each smallest enclosing circle is computed in constant time from at most three points. Storage is proportional to the number of simplices, which is O(n^2) for edges and O(n^3) for triangles; the demo keeps the edge and triangle lists only.",
        uses: [
            "Topological data analysis of point clouds",
            "Approximating the union of balls in coverage and sensor problems",
            "Building witness complexes and persistence diagrams",
        ],
        references: [
            "Cech, Theorie generale des varietes et de leurs theoremes de Betti, Fundamenta Mathematicae 18 (1932)",
            "Edelsbrunner and Harer, Computational Topology: An Introduction, American Mathematical Society",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 11",
        ],
        workedExample:
            "For the unit square corners with r = 0.5, each side is 1 = 2r so all four edges appear. The three-ball covers at a corner still miss the opposite corner, so no triangle appears; with r = 0.8 every triple has an enclosing radius below r and the full complex fills in.",
    },
};

export default module;
