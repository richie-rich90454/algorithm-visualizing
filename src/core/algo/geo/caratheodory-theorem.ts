/**
 * caratheodory-theorem.ts - Caratheodory's Theorem in the Plane
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a point set and a query point inside their convex hull, searches the
 * triples in lexicographic order for one whose triangle contains the query.
 * Caratheodory's theorem guarantees that at most three points suffice in the
 * plane, so the search always succeeds when the query is in the hull.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) in the worst case (O(n^3) triples, constant test each)
 *   Space: O(n) for the points and the query
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Input points and the query are nodes.
 *   - The candidate triangle is drawn as edges.
 *   - The candidate triangle is YELLOW (comparing); the query turns RED
 *     (swapped) when outside; the witness triangle is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | string[] | number[]>;

const DEFAULT_POINTS: Point[] = [
    [0, 0],
    [6, 0],
    [6, 4],
    [3, 5],
    [0, 4],
    [2, 2],
    [4, 2],
];
const DEFAULT_QUERY: Point = [3, 2.5];

function barycentric(p: Point, a: Point, b: Point, c: Point): [number, number, number] | null {
    const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(denominator) < 1e-12) return null;
    const l1 =
        ((b[1] - c[1]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[1] - c[1])) / denominator;
    const l2 =
        ((c[1] - a[1]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[1] - c[1])) / denominator;
    return [l1, l2, 1 - l1 - l2];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; query?: Point } | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point)
            : DEFAULT_POINTS;
    const query: Point = Array.isArray(task.query)
        ? [Number(task.query[0]) || 0, Number(task.query[1]) || 0]
        : DEFAULT_QUERY;
    const n = points.length;
    let step = 0;
    let witness: number[] = [];
    let witnessBarycentric: number[] = [];

    const node = (index: number, state: EntityState): VisualEntity => {
        const point = points[index] as Point;
        return {
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: point,
            state,
            x: point[0] * 55,
            y: -point[1] * 55,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1] },
        };
    };

    const queryNode = (state: EntityState): VisualEntity => ({
        id: "q",
        type: "node" as const,
        label: "p",
        value: query,
        state,
        x: query[0] * 55,
        y: -query[1] * 55,
        width: 0,
        height: 0,
        metadata: { x: query[0], y: query[1] },
    });

    const edge = (i: number, j: number, state: EntityState): VisualEdge => ({
        id: `e-${Math.min(i, j)}-${Math.max(i, j)}`,
        sourceId: `p-${i}`,
        targetId: `p-${j}`,
        label: "",
        state,
        directed: false,
    });

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        queryState: EntityState = "highlight",
        edges: VisualEdge[] = [],
        meta: Meta = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            ...points.map((_, index) => node(index, states.get(index) ?? "unvisited")),
            queryNode(queryState),
        ],
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta: { query: `${query[0]},${query[1]}`, ...meta },
    });

    yield frame(
        0,
        `Point set of size ${n} and a query point p.`,
        new Map(points.map((_, index) => [index, "idle" as EntityState])),
        "highlight",
    );

    let tested = 0;
    outer: for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            for (let k = j + 1; k < n; k += 1) {
                tested += 1;
                const triangle = [edge(i, j, "comparing"), edge(j, k, "comparing"), edge(i, k, "comparing")];
                const states = new Map<number, EntityState>([
                    [i, "comparing"],
                    [j, "comparing"],
                    [k, "comparing"],
                ]);
                yield frame(
                    1,
                    `Test triple (${i}, ${j}, ${k}).`,
                    states,
                    "highlight",
                    triangle,
                    { triple: [i, j, k] },
                );
                const weights = barycentric(
                    query,
                    points[i] as Point,
                    points[j] as Point,
                    points[k] as Point,
                );
                const inside = weights !== null && weights.every((value) => value >= -1e-9);
                yield frame(
                    2,
                    weights
                        ? `Barycentric weights (${weights.map((value) => value.toFixed(3)).join(", ")}).`
                        : `Triple (${i}, ${j}, ${k}) is degenerate and has no barycentric frame.`,
                    states,
                    inside ? "path" : "swapped",
                    triangle,
                    weights ? { barycentric: weights } : {},
                );
                if (inside && weights) {
                    witness = [i, j, k];
                    witnessBarycentric = weights;
                    yield frame(
                        3,
                        `All weights are nonnegative, so p lies inside triangle (${i}, ${j}, ${k}).`,
                        new Map([
                            [i, "sorted"],
                            [j, "sorted"],
                            [k, "sorted"],
                        ]),
                        "sorted",
                        triangle.map((entry) => ({ ...entry, state: "sorted" as EntityState })),
                        { barycentric: weights },
                    );
                    break outer;
                }
            }
        }
    }

    if (witness.length === 0) {
        yield frame(
            3,
            `No tested triple contains p; it may lie outside the convex hull.`,
            new Map(points.map((_, index) => [index, "error" as EntityState])),
            "error",
            [],
        );
    }

    yield frame(
        4,
        witness.length > 0
            ? `Done: p is a convex combination of points ${witness.join(", ")}.`
            : `Done: no witness triple was found.`,
        new Map(
            points.map((_, index) => [
                index,
                witness.includes(index) ? ("sorted" as EntityState) : ("idle" as EntityState),
            ]),
        ),
        witness.length > 0 ? "sorted" : "error",
        witness.length >= 3
            ? [
                  edge(witness[0] as number, witness[1] as number, "sorted"),
                  edge(witness[1] as number, witness[2] as number, "sorted"),
                  edge(witness[0] as number, witness[2] as number, "sorted"),
              ]
            : [],
        { witness, barycentric: witnessBarycentric, tested },
    );
}

const module: AlgorithmModule = {
    id: "caratheodory-theorem",
    name: "Caratheodory Theorem",
    category: "geometry",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, query: DEFAULT_QUERY },
    visualType: "point",
    run,
    pseudocode: [
        "read the point set P and the query point p",
        "for each triple (i, j, k) in lexicographic order",
        "express p in barycentric coordinates of triangle ijk",
        "if all three coordinates are nonnegative, p is inside",
        "done: p lies in the convex hull of at most three points",
    ],
    education: {
        intuition:
            "A point inside a polygon can always be blamed on a small team of vertices: in the plane, three are enough. The theorem says that any convex combination of many points can be rewritten as a convex combination of at most d + 1 of them in dimension d. In the plane that means a triangle, even if the original hull had a thousand corners.",
        invariants: [
            "The barycentric coordinates of p with respect to a nondegenerate triangle sum to one.",
            "All three coordinates are nonnegative exactly when p lies in the closed triangle.",
            "The witness triple is the first one in lexicographic order that contains p.",
        ],
        correctness:
            "Write p as a convex combination of points in P. If more than three coefficients are positive, the corresponding points are affinely dependent in the plane, so there is a nontrivial relation among their difference vectors. Adding a suitable multiple of that relation to the coefficients preserves the sum and the weighted average, and the multiple can be chosen so that one coefficient becomes zero while the rest stay nonnegative. Repeating removes points until at most three remain. The exhaustive search finds such a triple when it exists, and the barycentric test decides containment exactly.",
        complexityRationale:
            "There are O(n^3) triples and each barycentric test is a constant number of arithmetic operations, so the search runs in O(n^3) time and keeps O(n) coordinates.",
        uses: [
            "Dimension reduction in convex optimization",
            "Bounding the number of support points of an optimal solution",
            "Explaining why linear programs have basic feasible solutions",
        ],
        references: [
            "Caratheodory, Uber den Variabilitatsbereich der Koeffizienten von Potenzreihen, Mathematische Annalen 64 (1907)",
            "Eckhoff, Helly, Radon, and Caratheodory type theorems, Handbook of Convex Geometry (1993)",
            "Matousek, Lectures on Discrete Geometry, Springer",
        ],
        workedExample:
            "For the query (3,2.5) and the seven default points, the triple (0,1,3) is the first containing triangle: its barycentric weights are all positive, so the query is a convex combination of (0,0), (6,0), and (3,5).",
    },
};

export default module;
