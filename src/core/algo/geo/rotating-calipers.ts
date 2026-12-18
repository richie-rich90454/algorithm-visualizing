/**
 * rotating-calipers.ts – Rotating Calipers (convex polygon diameter)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rotating calipers finds the diameter (maximum distance pair) of a convex
 * polygon in O(n) by sweeping two parallel "caliper" lines around the
 * polygon. The antipodal pair supporting the polygon under the current caliper
 * angle advances monotonically, so each vertex is visited a constant number of
 * times. The maximum distance between antipodal pairs is the diameter.
 *
 * This educational version uses the classic antipodal-pair walk over a convex
 * polygon's vertices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current antipodal pair is YELLOW (comparing).
 *   - The diameter pair is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires a convex polygon (e.g. from a convex hull algorithm).
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

/**
 * The Rotating Calipers generator.
 *
 * @param input `{ polygon }` – a convex polygon.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Point[] } | null) ?? {};
    const polygon: Point[] = task.polygon ?? [
        [0, 0],
        [4, 0],
        [5, 2],
        [4, 4],
        [0, 4],
        [-1, 2],
    ];
    const n = polygon.length;
    const at = (i: number): Point => polygon[((i % n) + n) % n]!;
    const cross = (o: Point, a: Point, b: Point): number =>
        (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const triArea = (i: number, j: number, k: number): number =>
        Math.abs(cross(at(i), at(j), at(k)));
    const distance = (i: number, j: number): number =>
        Math.hypot(at(i)[0] - at(j)[0], at(i)[1] - at(j)[1]);

    let step = 0;
    const edges: VisualEdge[] = Array.from({ length: n }, (_, i) => ({
        id: `e-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % n}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const entities = (hot: number[], done: number[] = []): VisualEntity[] =>
        polygon.map(([x, y], index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: [x, y],
            state: done.includes(index)
                ? ("sorted" as const)
                : hot.includes(index)
                  ? ("comparing" as const)
                  : ("unvisited" as const),
            x: x * 30,
            y: -y * 30,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    yield {
        stepNumber: step,
        entities: entities([]),
        edges: edges.map((e) => ({ ...e })),
        description: `Polygon (${n} vertices) – rotating calipers hunt the diameter.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: n },
    };
    step += 1;

    if (n < 2) {
        yield {
            stepNumber: step,
            entities: entities([]),
            edges: edges.map((e) => ({ ...e })),
            description:
                n === 0 ? "No vertices – no diameter." : "A single vertex has no diameter.",
            codeLineNumber: 0,
            layout: "point",
            meta: { vertices: n },
        };
        return;
    }

    let bestDist = -1;
    let bestPair: [number, number] = [0, 0];
    let j = 1;
    for (let i = 0; i < n; i += 1) {
        const next = (i + 1) % n;
        if (j === i) j = next;
        yield {
            stepNumber: step,
            entities: entities([i, j]),
            edges: edges.map((e) => ({ ...e })),
            description: `Point the calipers at edge ${i}–${next} and antipodal vertex ${j}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { anchor: i, antipodal: j, best: bestDist },
        };
        step += 1;
        let guard = 0;
        while (triArea(i, next, j + 1) > triArea(i, next, j) && guard < n) {
            j = (j + 1) % n;
            guard += 1;
            yield {
                stepNumber: step,
                entities: entities([i, j]),
                edges: edges.map((e) => ({ ...e })),
                description: `Rotate the calipers: vertex ${j} is now antipodal to edge ${i}–${next}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { anchor: i, antipodal: j, best: bestDist },
            };
            step += 1;
        }
        for (const k of [i, next]) {
            const d = distance(k, j);
            yield {
                stepNumber: step,
                entities: entities([k, j]),
                edges: edges.map((e) => ({ ...e })),
                description: `Measure antipodal pair (${k}, ${j}) = ${d.toFixed(2)} against best ${bestDist < 0 ? "none" : bestDist.toFixed(2)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { pair: [k, j], best: bestDist },
            };
            step += 1;
            if (d > bestDist) {
                bestDist = d;
                bestPair = [k, j];
                yield {
                    stepNumber: step,
                    entities: entities([k, j], [k, j]),
                    edges: edges.map((e) => ({ ...e })),
                    description: `Farthest pair improved to (${k}, ${j}) at distance ${d.toFixed(2)}.`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: { pair: [k, j], best: bestDist },
                };
                step += 1;
            }
        }
    }

    const diameterEdge: VisualEdge = {
        id: "diameter",
        sourceId: `p-${bestPair[0]}`,
        targetId: `p-${bestPair[1]}`,
        label: bestDist.toFixed(2),
        state: "path",
        directed: false,
    };
    yield {
        stepNumber: step,
        entities: entities([], bestPair),
        edges: [...edges.map((e) => ({ ...e })), diameterEdge],
        description: `Diameter: vertices ${bestPair[0]} and ${bestPair[1]} at distance ${bestDist.toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { bestPair, bestDist },
    };
}

/** The Rotating Calipers module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rotating calipers finds the diameter of a convex polygon, the farthest pair of vertices, without checking every pair. Two parallel supporting lines are rotated around the polygon; the antipodal vertex pairs they touch advance monotonically, and the largest distance among those pairs is the diameter.",
        invariants: [
            "The two calipers remain parallel and each touches the polygon.",
            "Antipodal indices advance forward around the polygon and never retreat.",
            "A diameter endpoint pair is always antipodal for some caliper orientation.",
        ],
        correctness:
            "For a convex polygon, any pair realizing the maximum distance is supported by parallel lines through its endpoints, so it is an antipodal pair. As the calipers rotate through 180 degrees, the antipodal relationship advances monotonically and every antipodal pair is visited. Taking the maximum distance over all such pairs therefore captures the true diameter, and the monotone walk visits each vertex a constant number of times.",
        complexityRationale:
            "The caliper indices make only O(n) total advances, so time is O(n) once a convex polygon is given. Only a few indices and coordinates are kept, giving O(1) auxiliary space.",
        uses: [
            "Computing the width and diameter of convex shapes",
            "Bounding box and packing computations in CAD",
            "Collision detection preprocessing for convex hulls",
        ],
        references: [
            "Shamos, Computational Geometry, PhD thesis, Yale University, 1978",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 4",
        ],
        workedExample:
            "For the rectangle (0,0), (3,0), (3,1), (0,1), the antipodal pairs include (0,0)-(3,1) and (3,0)-(0,1), both at distance sqrt(10). That is the largest antipodal distance, so the diameter is sqrt(10).",
    },

    id: "rotating-calipers",
    name: "Rotating Calipers",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    // A convex hexagon; the diameter spans the widest pair.
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [5, 2],
            [4, 4],
            [0, 4],
            [-1, 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the convex polygon vertices",
        "point calipers at the first antipodal pair",
        "rotate to the next antipodal pair",
        "measure each pair distance against the best",
        "keep the farthest pair seen so far",
        "done: the winning pair plus distance give the diameter",
    ],
};

export default module;
