/**
 * wachspress-coordinates.ts - Wachspress Barycentric Coordinates
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Wachspress coordinates generalize barycentric coordinates from a triangle to
 * a convex polygon. For an interior point p and consecutive vertices
 * a = v[i-1], v[i], b = v[i+1] the raw weight of v[i] is
 *
 *   raw[i] = area(a, v[i], b) / (area(a, v[i], p) * area(v[i], b, p))
 *
 * and the coordinates are the normalized raw weights. On a triangle every raw
 * weight is proportional to the matching barycentric coordinate, and on any
 * convex polygon the coordinates are nonnegative, sum to one, and reproduce
 * every linear function exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n polygon vertices
 *   Space: O(n) for the weight array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Polygon vertices are nodes; the query point p is a pivot node.
 *   - The vertex being processed is active, finished vertices are visited.
 *   - Spokes from p to each vertex show the triangles being measured.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function triangleArea(a: Point, b: Point, c: Point): number {
    return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
}

function signedArea(points: Point[]): number {
    let total = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i] as Point;
        const b = points[(i + 1) % points.length] as Point;
        total += a[0] * b[1] - b[0] * a[1];
    }
    return total / 2;
}

function makeEntities(
    points: Point[],
    query: Point,
    states: Map<number, EntityState>,
    weights: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `vertex-${index}`,
        type: "node" as const,
        label: `v${index}`,
        value: [x, y],
        state: states.get(index) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, x, y, weight: weights[index] ?? 0 },
    }));
    entities.push({
        id: "query",
        type: "node",
        label: "p",
        value: [query[0], query[1]],
        state: "pivot",
        x: query[0],
        y: query[1],
        width: 0,
        height: 0,
        metadata: { x: query[0], y: query[1] },
    });
    return entities;
}

function makeEdges(points: Point[], current: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < points.length; i += 1) {
        edges.push({
            id: `edge-${i}`,
            sourceId: `vertex-${i}`,
            targetId: `vertex-${(i + 1) % points.length}`,
            label: "",
            state: i === current ? "active" : i < current ? "visited" : "idle",
            directed: false,
        });
        edges.push({
            id: `spoke-${i}`,
            sourceId: "query",
            targetId: `vertex-${i}`,
            label: "",
            state: i === current ? "highlight" : "idle",
            directed: false,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Point[]; point?: Point } | null) ?? {};
    let points: Point[] = Array.isArray(task.polygon) && task.polygon.length >= 3
        ? task.polygon.map((p) => [p[0], p[1]] as Point)
        : [
              [100, 250],
              [180, 100],
              [360, 100],
              [440, 250],
              [270, 380],
          ];
    if (signedArea(points) < 0) {
        points = [...points].reverse();
    }
    const query: Point = Array.isArray(task.point) ? [task.point[0], task.point[1]] : [270, 230];

    const n = points.length;
    const raw = new Array<number>(n).fill(0);
    const weights = new Array<number>(n).fill(0);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeEntities(points, query, new Map(), weights),
        edges: makeEdges(points, -1),
        description: `Convex polygon with ${n} vertices and interior point p = (${query[0]}, ${query[1]}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: n },
    };

    for (let i = 0; i < n; i += 1) {
        const a = points[(i - 1 + n) % n] as Point;
        const v = points[i] as Point;
        const b = points[(i + 1) % n] as Point;
        const states = new Map<number, EntityState>([[i, "active"]]);
        for (let k = 0; k < i; k += 1) {
            states.set(k, "visited");
        }

        yield {
            stepNumber: step++,
            entities: makeEntities(points, query, states, weights),
            edges: makeEdges(points, i),
            description: `Vertex ${i}: neighbors are v${(i - 1 + n) % n} and v${(i + 1) % n}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { vertex: i },
        };

        const ear = triangleArea(a, v, b);
        yield {
            stepNumber: step++,
            entities: makeEntities(points, query, states, weights),
            edges: makeEdges(points, i),
            description: `Ear area of (v${(i - 1 + n) % n}, v${i}, v${(i + 1) % n}) = ${ear.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { vertex: i, ear },
        };

        const left = triangleArea(a, v, query);
        const right = triangleArea(v, b, query);
        const sideProduct = left * right;
        yield {
            stepNumber: step++,
            entities: makeEntities(points, query, states, weights),
            edges: makeEdges(points, i),
            description: `Side product = ${left.toFixed(3)} * ${right.toFixed(3)} = ${sideProduct.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { vertex: i, left, right, sideProduct },
        };

        raw[i] = Math.abs(sideProduct) > 1e-12 ? ear / sideProduct : 0;
        yield {
            stepNumber: step++,
            entities: makeEntities(points, query, states, weights),
            edges: makeEdges(points, i),
            description: `Raw weight of v${i} = ${raw[i].toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { vertex: i, raw: raw[i] },
        };
    }

    const total = raw.reduce((sum, value) => sum + value, 0);
    for (let i = 0; i < n; i += 1) {
        weights[i] = total > 1e-12 ? (raw[i] as number) / total : 1 / n;
    }
    const allVisited = new Map<number, EntityState>(
        points.map((_, index) => [index, "visited"] as [number, EntityState]),
    );

    yield {
        stepNumber: step++,
        entities: makeEntities(points, query, allVisited, weights),
        edges: makeEdges(points, n),
        description: `Normalize by the total raw weight ${total.toFixed(4)}; the coordinates sum to one.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { weights: [...weights], total },
    };

    const reproduced: Point = [0, 0];
    for (let i = 0; i < n; i += 1) {
        const v = points[i] as Point;
        reproduced[0] += (weights[i] as number) * v[0];
        reproduced[1] += (weights[i] as number) * v[1];
    }
    const error = Math.hypot(reproduced[0] - query[0], reproduced[1] - query[1]);

    yield {
        stepNumber: step,
        entities: makeEntities(points, query, allVisited, weights),
        edges: makeEdges(points, n),
        description: `Weights reproduce p as (${reproduced[0].toFixed(3)}, ${reproduced[1].toFixed(3)}), error ${error.toExponential(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { weights: [...weights], reproduced, error },
    };
}

const module: AlgorithmModule = {
    id: "wachspress-coordinates",
    name: "Wachspress Coordinates",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [100, 250],
            [180, 100],
            [360, 100],
            [440, 250],
            [270, 380],
        ],
        point: [270, 230],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read convex polygon v[0..n-1] and interior point p",
        "for each vertex i, let a = v[i-1] and b = v[i+1]",
        "earArea <- area(a, v[i], b)",
        "sideProduct <- area(a, v[i], p) * area(v[i], b, p)",
        "raw[i] <- earArea / sideProduct",
        "weight[i] <- raw[i] / sum(raw)",
        "report weights; sum(weight[i] * v[i]) reproduces p",
    ],
    education: {
        intuition:
            "Barycentric coordinates on a triangle say how to blend the three corners to obtain an interior point. On a convex polygon there are many ways to generalize that idea; Wachspress uses the area of each corner triangle divided by the product of the two triangles it forms with the query point. Vertices whose adjacent edges are nearly collinear with the query get small weights, while a vertex that tightly brackets the point gets a large one.",
        invariants: [
            "Every weight is nonnegative and the weights sum to one.",
            "The coordinates reproduce any linear function: sum(weight[i] * v[i]) = p.",
            "On a triangle the weights equal the barycentric coordinates.",
            "Vertices adjacent to p receive weights that reflect their incident triangle areas.",
        ],
        correctness:
            "The raw weight is the ear area divided by the product of the two query-point triangle areas. Normalizing makes the weights a partition of unity. Linear precision follows from the identity that the normalized weights satisfy the two coordinate equations as well as the sum-to-one equation; on a triangle the formula reduces to area(p, v[j], v[k]) / area(v[0], v[1], v[2]), which is exactly the barycentric coordinate. Convexity keeps every triangle area positive, so the weights stay nonnegative.",
        complexityRationale:
            "Each vertex needs a constant number of triangle areas, so one pass costs O(n) time. Storing the raw and normalized arrays costs O(n) space, which is also the size of the coordinate vector that is returned.",
        uses: [
            "Polygonal finite elements and meshless methods",
            "Interpolation on convex polygons in graphics and geometry processing",
            "Shape functions for polyhedral elements in engineering analysis",
            "Blending vertex attributes inside a convex region",
        ],
        references: [
            "Wachspress, A Rational Finite Element Basis (1975)",
            "Meyer, Lee, Barr, and Desbrun, Generalized Barycentric Coordinates on Irregular Polygons, Journal of Graphics Tools (2002)",
            "Floater, Wachspress and Mean Value Coordinates, in Approximation Theory XIV (2014)",
        ],
        workedExample:
            "Take the unit square with vertices (0,0), (1,0), (1,1), (0,1) and p = (0.25, 0.5). Every ear area is 0.5. The weights come out (0.375, 0.125, 0.125, 0.375), which sum to one and blend the vertices back to (0.25, 0.5).",
    },
};

export default module;
