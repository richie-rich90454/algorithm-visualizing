/**
 * desargues-theorem.ts - Desargues's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds two triangles whose corresponding vertices lie on three rays through
 * a common center O. Desargues says the intersections of corresponding sides
 * are collinear, and that line is the axis of perspectivity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every vertex, center, and side intersection is a node.
 *   - Triangle sides, rays from O, and the axis are edges.
 *   - The side pair being intersected is YELLOW (comparing); the axis is
 *     BLUE (path) and the finished figure is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | string[] | number[]>;

const CENTER: Point = [3, 2];
const TRIANGLE: [Point, Point, Point] = [
    [0, 0],
    [7, 1],
    [2, 6],
];
const SCALES = [1.8, 1.2, 0.6];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function add(a: Point, b: Point): Point {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Point, factor: number): Point {
    return [a[0] * factor, a[1] * factor];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

/** Intersection of the lines through p1p2 and p3p4, or null when parallel. */
function lineIntersection(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(p3, p1), d2) / denominator;
    return add(p1, scale(d1, t));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { center?: Point; triangle?: Point[]; scales?: number[] } | null) ?? {};
    const center = Array.isArray(task.center)
        ? ([Number(task.center[0]) || 0, Number(task.center[1]) || 0] as Point)
        : CENTER;
    const triangle =
        Array.isArray(task.triangle) && task.triangle.length === 3
            ? (task.triangle.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point) as [
                  Point,
                  Point,
                  Point,
              ])
            : TRIANGLE;
    const scales =
        Array.isArray(task.scales) && task.scales.length === 3
            ? task.scales.map((value) => (Number(value) > 0 ? Number(value) : 1))
            : SCALES;
    const [va, vb, vc] = triangle;
    const second: [Point, Point, Point] = [
        add(center, scale(sub(va, center), scales[0] as number)),
        add(center, scale(sub(vb, center), scales[1] as number)),
        add(center, scale(sub(vc, center), scales[2] as number)),
    ];
    const [va2, vb2, vc2] = second;

    const sides: Array<[Point, Point, Point, Point, string]> = [
        [va, vb, va2, vb2, "AB with A'B'"],
        [vb, vc, vb2, vc2, "BC with B'C'"],
        [vc, va, vc2, va2, "CA with C'A'"],
    ];
    const rawIntersections = sides.map(([p1, p2, p3, p4]) => lineIntersection(p1, p2, p3, p4));
    const intersections: Point[] = rawIntersections.map((point, index) => {
        if (point) return point;
        const [p1, p2, p3, p4] = sides[index] as [Point, Point, Point, Point, string];
        return scale(add(add(p1, p2), add(p3, p4)), 0.25);
    });
    const finite = rawIntersections.every((point) => point !== null);
    const [ix, iy, iz] = intersections as [Point, Point, Point];
    const area = Math.abs(cross(sub(iy, ix), sub(iz, ix)));
    const collinear = finite && area < 1e-6;

    let step = 0;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "o", point: center, label: "O" },
        { id: "a", point: va, label: "A" },
        { id: "b", point: vb, label: "B" },
        { id: "c", point: vc, label: "C" },
        { id: "a2", point: va2, label: "A'" },
        { id: "b2", point: vb2, label: "B'" },
        { id: "c2", point: vc2, label: "C'" },
        { id: "x", point: ix, label: "X" },
        { id: "y", point: iy, label: "Y" },
        { id: "z", point: iz, label: "Z" },
    ];

    const entity = (id: string, point: Point, label: string, state: EntityState): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * 60,
        y: -point[1] * 60,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    });

    const edge = (
        id: string,
        sourceId: string,
        targetId: string,
        state: EntityState,
    ): VisualEdge => ({ id, sourceId, targetId, label: "", state, directed: false });

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        edges: VisualEdge[] = [],
        meta: Meta = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: definitions.map((entry) =>
            entity(entry.id, entry.point, entry.label, states.get(entry.id) ?? "unvisited"),
        ),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const firstTriangle = (state: EntityState): VisualEdge[] => [
        edge("t1-ab", "a", "b", state),
        edge("t1-bc", "b", "c", state),
        edge("t1-ca", "c", "a", state),
    ];
    const secondTriangle = (state: EntityState): VisualEdge[] => [
        edge("t2-ab", "a2", "b2", state),
        edge("t2-bc", "b2", "c2", state),
        edge("t2-ca", "c2", "a2", state),
    ];
    const rays = (state: EntityState): VisualEdge[] => [
        edge("ray-a", "o", "a2", state),
        edge("ray-b", "o", "b2", state),
        edge("ray-c", "o", "c2", state),
    ];

    yield frame(
        0,
        `Triangle ABC and the center O.`,
        new Map([
            ["o", "highlight"],
            ["a", "active"],
            ["b", "active"],
            ["c", "active"],
        ]),
        firstTriangle("idle"),
    );

    yield frame(
        1,
        `Place A', B', C' on the rays OA, OB, OC.`,
        new Map([
            ["o", "highlight"],
            ["a2", "comparing"],
            ["b2", "comparing"],
            ["c2", "comparing"],
        ]),
        [...firstTriangle("idle"), ...rays("comparing")],
        { scales },
    );

    yield frame(
        2,
        `Draw the second triangle A'B'C'.`,
        new Map([
            ["a2", "active"],
            ["b2", "active"],
            ["c2", "active"],
        ]),
        [...firstTriangle("idle"), ...rays("idle"), ...secondTriangle("active")],
    );

    for (let index = 0; index < 3; index += 1) {
        const pairId = ["x", "y", "z"][index] as string;
        const label = (sides[index] as [Point, Point, Point, Point, string])[4];
        const point = rawIntersections[index];
        const foundStates = new Map<string, EntityState>();
        for (let k = 0; k <= index; k += 1) {
            foundStates.set(["x", "y", "z"][k] as string, k === index ? "comparing" : "path");
        }
        yield frame(
            3 + index,
            point
                ? `Intersect ${label} at ${pairId} = (${point[0].toFixed(2)}, ${point[1].toFixed(2)}).`
                : `${label} are parallel and meet at infinity.`,
            foundStates,
            [
                ...firstTriangle("idle"),
                ...secondTriangle("idle"),
                ...rays("idle"),
                edge(`pair-${index}`, ["a", "b", "c"][index] as string, ["b", "c", "a"][index] as string, "comparing"),
                edge(`pair2-${index}`, ["a2", "b2", "c2"][index] as string, ["b2", "c2", "a2"][index] as string, "comparing"),
            ],
            { pair: index, finite: point !== null },
        );
    }

    yield frame(
        6,
        `Draw the axis through X and Y.`,
        new Map([
            ["x", "path"],
            ["y", "path"],
        ]),
        [...firstTriangle("idle"), ...secondTriangle("idle"), edge("axis-xy", "x", "y", "path")],
    );

    yield frame(
        7,
        `Check that Z lies on the same line: ${collinear ? "yes" : "not for this configuration"}.`,
        new Map([
            ["x", "path"],
            ["y", "path"],
            ["z", "comparing"],
        ]),
        [
            ...firstTriangle("idle"),
            ...secondTriangle("idle"),
            edge("axis-xy", "x", "y", "path"),
            edge("axis-yz", "y", "z", "comparing"),
        ],
        { collinear, area },
    );

    yield frame(
        8,
        `Done: X, Y, Z form the axis of perspectivity.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [
            ...firstTriangle("sorted"),
            ...secondTriangle("sorted"),
            edge("axis-final", "x", "z", "sorted"),
        ],
        { collinear },
    );
}

const module: AlgorithmModule = {
    id: "desargues-theorem",
    name: "Desargues Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { center: CENTER, triangle: TRIANGLE, scales: SCALES },
    visualType: "point",
    run,
    pseudocode: [
        "read the center O and the triangle ABC",
        "choose A', B', C' on the rays OA, OB, OC",
        "draw the second triangle A'B'C'",
        "intersect AB with A'B' at X",
        "intersect BC with B'C' at Y",
        "intersect CA with C'A' at Z",
        "draw the line through X and Y",
        "check that Z lies on the same line",
        "done: the three intersections form the axis of perspectivity",
    ],
    education: {
        intuition:
            "Two triangles are in perspective when the lines joining corresponding vertices all pass through one point, like a scene and its shadow cast from a lamp. Desargues says this viewpoint condition is equivalent to a second, dual condition: the three intersections of corresponding sides lie on one line. The theorem is the cornerstone of projective geometry because it survives any projection.",
        invariants: [
            "The lines AA', BB', CC' all pass through O.",
            "X lies on AB and on A'B', Y on BC and B'C', Z on CA and C'A'.",
            "When the configuration is finite, X, Y, Z are collinear.",
        ],
        correctness:
            "Work in projective coordinates with O as the origin. Since A' is a multiple of A, B' a multiple of B, and C' a multiple of C, the intersection X of AB with A'B' solves a linear combination whose coefficients force X to lie on a fixed line determined by the three scale factors. Applying the same computation to Y and Z gives the same line equation, so all three points satisfy it. Conversely, if the side intersections are collinear, a projective duality argument recovers the concurrence of AA', BB', CC'.",
        complexityRationale:
            "The construction evaluates three line intersections, each a constant number of arithmetic operations on coordinates. Storing ten points is constant, so time and space are both O(1).",
        uses: [
            "Projective geometry and perspective drawing",
            "Camera projection and vanishing-point analysis",
            "Structural rigidity and incidence theorem proving",
        ],
        references: [
            "Desargues, Brouillon project d'une atteinte aux evenemens des rencontres du cone avec un plan, 1639",
            "Coxeter, Introduction to Geometry, Wiley",
            "Richter-Gebert, Perspectives on Projective Geometry, Springer",
        ],
        workedExample:
            "Take O at the origin and the triangle (1,0), (0,1), (1,1). Scaling the three vertices by 2, 3, and 4 gives A' = (2,0), B' = (0,3), C' = (4,4). The intersections of AB with A'B', BC with B'C', and CA with C'A' all satisfy the same linear equation, illustrating the axis of perspectivity.",
    },
};

export default module;
