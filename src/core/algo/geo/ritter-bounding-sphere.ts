/**
 * ritter-bounding-sphere.ts - Ritter's Bounding Sphere
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds a small sphere that contains a cloud of points with a single linear
 * pass. The sphere starts at the first point with radius zero. For every later
 * point that falls outside, the sphere grows just enough to swallow it: the
 * new radius is the average of the old radius and the point's distance, and
 * the center slides along the line toward the point by exactly the amount the
 * surface has to move.
 *
 * The result is not the smallest enclosing sphere, but it is never more than
 * twice the optimal radius and it costs O(n) time instead of the O(n) expected
 * time of an exact solver with much larger constants.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1) extra
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes projected from 3D onto the plane with a fixed oblique
 *     projection.
 *   - The growing sphere is the large circle centered on the current center.
 *   - The point under consideration is YELLOW (comparing) and its distance
 *     spoke to the center is drawn as an edge.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - After every step every processed point lies inside the sphere.
 *   - The radius never decreases.
 *   - The final radius is at most twice the radius of the minimal sphere.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Vec3 = [number, number, number];

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parsePoints(input: unknown): Vec3[] {
    const task = (input as { points?: unknown } | null) ?? {};
    const raw = Array.isArray(task.points) ? task.points : [];
    const points: Vec3[] = [];
    for (const entry of raw) {
        if (!Array.isArray(entry) || entry.length < 2) continue;
        points.push([toNumber(entry[0]), toNumber(entry[1]), toNumber(entry[2])]);
    }
    if (points.length === 0) {
        return [
            [0, 0, 0],
            [4, 0, 1],
            [0, 3, 0],
            [-2, 1, 2],
            [1, -2, 1],
            [3, 2, -1],
        ];
    }
    return points;
}

function project([x, y, z]: Vec3): [number, number] {
    return [x + 0.45 * z, y + 0.28 * z];
}

function distance(a: Vec3, b: Vec3): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Ritter's bounding sphere generator.
 *
 * @param input `{ points: number[][] }` - each entry is `[x, y, z?]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const points = parsePoints(input);
    const scale = 30;
    const projected = points.map(project);

    const pointNodes: VisualEntity[] = points.map((point, index) => {
        const [px = 0, py = 0] = projected[index] ?? [0, 0];
        return {
            id: `p-${index}`,
            type: "node" as const,
            label: `${index}`,
            value: point,
            state: "unvisited" as const,
            x: px * scale,
            y: -py * scale,
            width: 0,
            height: 0,
            metadata: { x: point[0], y: point[1], z: point[2] },
        };
    });

    let center: Vec3 = points[0] ?? [0, 0, 0];
    let radius = 0;
    let step = 0;

    const centerNode = (): VisualEntity => {
        const [cx = 0, cy = 0] = project(center);
        return {
            id: "center",
            type: "node",
            label: "c",
            value: center,
            state: "active",
            x: cx * scale,
            y: -cy * scale,
            width: 2 * radius * scale,
            height: 2 * radius * scale,
            metadata: {
                x: center[0],
                y: center[1],
                z: center[2],
                radius: Number(radius.toFixed(6)),
            },
        };
    };

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        focus = -1,
    ): VisualFrame => {
        const edges: VisualEdge[] =
            focus >= 0
                ? [
                      {
                          id: `spoke-${focus}`,
                          sourceId: "center",
                          targetId: `p-${focus}`,
                          label: "",
                          state: "comparing",
                          directed: false,
                      },
                  ]
                : [];
        return {
            stepNumber: step++,
            entities: [...pointNodes.map((node) => ({ ...node })), centerNode()],
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    yield snapshot(0, `Given ${points.length} points in space.`, { count: points.length });
    yield snapshot(
        1,
        `Start with the center at the first point and radius r = 0.`,
        { cx: center[0], cy: center[1], cz: center[2], radius },
    );

    for (let index = 1; index < points.length; index += 1) {
        const point = points[index] ?? [0, 0, 0];
        yield snapshot(2, `Consider point ${index}.`, { index }, index);
        const d = distance(center, point);
        yield snapshot(
            3,
            `Distance from point ${index} to the center is ${d.toFixed(4)}.`,
            { index, distance: Number(d.toFixed(6)) },
            index,
        );
        yield snapshot(
            4,
            `Compare d = ${d.toFixed(4)} with r = ${radius.toFixed(4)}.`,
            { index, distance: Number(d.toFixed(6)), radius: Number(radius.toFixed(6)) },
            index,
        );
        if (d > radius) {
            const nextRadius = (radius + d) / 2;
            const travel = d === 0 ? 0 : (d - nextRadius) / d;
            center = [
                center[0] + travel * (point[0] - center[0]),
                center[1] + travel * (point[1] - center[1]),
                center[2] + travel * (point[2] - center[2]),
            ];
            radius = nextRadius;
            yield snapshot(
                5,
                `Grow the sphere to r = ${radius.toFixed(4)} and move the center toward point ${index}.`,
                {
                    index,
                    radius: Number(radius.toFixed(6)),
                    cx: Number(center[0].toFixed(6)),
                    cy: Number(center[1].toFixed(6)),
                    cz: Number(center[2].toFixed(6)),
                },
            );
        }
    }

    yield snapshot(
        6,
        `Done: every point lies within radius ${radius.toFixed(4)} of the center.`,
        {
            radius: Number(radius.toFixed(6)),
            cx: Number(center[0].toFixed(6)),
            cy: Number(center[1].toFixed(6)),
            cz: Number(center[2].toFixed(6)),
        },
    );
}

/** Ritter's bounding sphere module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ritter-bounding-sphere",
    name: "Ritter's Bounding Sphere",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        points: [
            [0, 0, 0],
            [4, 0, 1],
            [0, 3, 0],
            [-2, 1, 2],
            [1, -2, 1],
            [3, 2, -1],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given a set of points in space",
        "center c <- first point; radius r <- 0",
        "for each remaining point p",
        "  d <- distance from p to c",
        "  if d > r then",
        "    r <- (r + d) / 2; c <- c + ((d - r) / d) * (p - c)",
        "done: the sphere around c with radius r contains every point",
    ],
    education: {
        intuition:
            "A bounding sphere is a cheap stand-in for a complex shape: if the sphere misses a point, neither can the shape. Ritter's trick is to grow the sphere lazily. Each outside point pulls the surface halfway toward itself, which is the smallest move that still reaches it, and the center shifts by the same amount so the old surface stays inside the new one.",
        invariants: [
            "Every point processed so far lies inside the current sphere.",
            "The radius is non-decreasing across the pass.",
            "The center always remains inside the convex hull of the processed points.",
        ],
        correctness:
            "Suppose the sphere with center c and radius r contains all processed points, and a new point p has distance d > r. Set r' = (r + d) / 2 and c' = c + ((d - r') / d)(p - c). For p, the distance to c' is d - (d - r') = r'. For any old point q, the distance to c' is at most |q - c| + |c - c'| <= r + (d - r') = r'. So the new sphere still contains everything. Points already inside are never lost, and the final sphere contains all of them.",
        complexityRationale:
            "Each point is visited once and every update is a constant number of vector operations, so the time is linear in the number of points. Only the current center and radius are stored beyond the input, so the extra space is constant.",
        uses: [
            "Broad-phase collision culling in physics and game engines",
            "Frustum and ray culling in rendering pipelines",
            "Bounding volumes for mesh hierarchies and spatial indexes",
        ],
        references: [
            "Ritter, 'An Efficient Bounding Sphere', Graphics Gems (1990)",
            "Ericson, Real-Time Collision Detection, Chapter 4 (2005)",
            "Welzl, 'Smallest Enclosing Disks (Balls and Ellipsoids)', Lecture Notes in Computer Science (1991)",
        ],
        workedExample:
            "Start at (0,0,0) with r = 0. The point (4,0,1) is at distance 4.1231, so the radius becomes 2.0616 and the center moves to (2,0,0.5). The point (0,3,0) is at distance 3.5 from that center, which is larger than 2.0616, so the radius grows to 2.7808 and the center shifts again. The remaining points only refine the result.",
    },
};

export default module;
