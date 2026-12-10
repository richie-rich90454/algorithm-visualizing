/**
 * point-in-polygon-ray.ts – Point in Polygon (ray casting)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The ray-casting algorithm decides whether a point lies inside a polygon by
 * shooting a horizontal ray to the right and counting how many edges it
 * crosses. If the count is odd the point is inside; if even, outside. This
 * works for both convex and non-convex (simple) polygons.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass over the polygon edges
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The polygon is drawn as a closed polyline.
 *   - The query point is YELLOW (comparing).
 *   - Edges crossed by the ray are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Edge cases (vertex hits, collinear edges) are handled with care.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Point in Polygon (ray) generator.
 *
 * @param input `{ polygon, point }` – a list of vertices and a query point.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { polygon?: Array<[number, number]>; point?: [number, number] } | null) ?? {};
    const polygon: Array<[number, number]> = task.polygon ?? [
        [0, 0],
        [4, 0],
        [4, 3],
        [2, 5],
        [0, 3],
    ];
    const point = task.point ?? [2, 1];

    const scale = 30;
    let step = 0;

    const entities: VisualEntity[] = polygon.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: "",
        value: [x * scale, -y * scale],
        state: "unvisited",
        x: x * scale,
        y: -y * scale,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    entities.push({
        id: "query",
        type: "node" as const,
        label: "?",
        value: [point[0] * scale, -point[1] * scale],
        state: "comparing",
        x: point[0] * scale,
        y: -point[1] * scale,
        width: 0,
        height: 0,
        metadata: { index: polygon.length },
    });

    const edges: VisualEdge[] = [];
    for (let i = 0; i < polygon.length; i += 1) {
        edges.push({
            id: `e-${i}`,
            sourceId: `p-${i}`,
            targetId: `p-${(i + 1) % polygon.length}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }

    // Frame 0: the polygon and the point.
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Is (${point[0]}, ${point[1]}) inside the polygon?`,
        codeLineNumber: 0,
        layout: "point",
        meta: { query: point },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Cast a horizontal ray rightward from the query point.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { query: point },
    };
    step += 1;

    // Ray casting: count edge crossings of the ray y = point.y going right.
    let crossings = 0;

    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];

        // Standard half-open rule: count when the edge straddles point.y.
        const straddles = a[1] > point[1] !== b[1] > point[1];
        if (straddles) {
            // x at which the ray crosses this edge.
            const xIntersect = a[0] + ((point[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
            if (xIntersect > point[0]) {
                crossings += 1;
                const edge = edges[i];
                if (edge) {
                    edge.state = "sorted";
                }
                yield {
                    stepNumber: step,
                    entities: entities.map((e) => ({ ...e })),
                    edges: edges.map((e) => ({ ...e })),
                    description: `Ray crosses edge ${i} at x=${xIntersect.toFixed(1)} → crossings=${crossings}.`,
                    codeLineNumber: 2,
                    layout: "point",
                    meta: { crossings },
                };
                step += 1;
                yield {
                    stepNumber: step,
                    entities: entities.map((e) => ({ ...e })),
                    edges: edges.map((e) => ({ ...e })),
                    description: `Toggle inside state: now ${crossings % 2 === 1 ? "inside" : "outside"}.`,
                    codeLineNumber: 3,
                    layout: "point",
                    meta: { crossings },
                };
                step += 1;
            }
        }
    }

    const inside = crossings % 2 === 1;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Ray crossed ${crossings} edge(s) → point is ${inside ? "INSIDE" : "OUTSIDE"}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { crossings, inside },
    };
}

/** The Point in Polygon (ray) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        "intuition": "Ray casting decides containment by shooting a horizontal ray from the query point to the right and counting how many polygon edges it crosses. An odd count means the point is inside, an even count means outside, and the rule works for both convex and non-convex simple polygons.",
        "invariants": [
            "The crossing count changes by one each time the ray passes the polygon boundary.",
            "Points outside the vertical span of an edge cannot have that edge cross the ray.",
            "Vertex and collinear cases are handled consistently so each crossing is counted once."
        ],
        "correctness": "Traveling along the ray from the query point to infinity, each boundary crossing toggles between inside and outside. Far away the point is certainly outside, so an odd number of crossings implies the starting point was inside and an even number implies outside. Careful half-open treatment of edge endpoints and collinear edges ensures each genuine crossing is counted exactly once.",
        "complexityRationale": "Every edge is examined once with constant work, so time is O(n). Only the running parity and a few coordinates are kept, so space is O(1).",
        "uses": [
            "Hit testing shapes in vector graphics and maps",
            "Determining whether a coordinate falls within a country boundary",
            "Point inclusion in game collision polygons"
        ],
        "references": [
            "O'Rourke, Computational Geometry in C, Chapter 5",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 2"
        ],
        "workedExample": "For the unit square and query (0.5,0.5), the ray to the right crosses the edge x = 1 once, an odd count, so the point is inside. For query (2,0.5) there are no crossings, so it is outside."
    },

    id: "point-in-polygon-ray",
    name: "Point in Polygon (Ray)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    // A concave polygon with the query point inside.
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 3],
            [2, 5],
            [0, 3],
        ],
        point: [2, 1],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from polygon edges and the query point",
        "cast a horizontal ray rightward from the point",
        "count each edge crossing along the ray",
        "toggle the inside state on every crossing",
        "done: odd crossings mean inside, even mean outside",
    ],
};

export default module;
