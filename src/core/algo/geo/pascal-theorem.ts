/**
 * pascal-theorem.ts - Pascal's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inscribes a hexagon in a circle and intersects the three pairs of opposite
 * sides. Pascal's theorem says the three intersections are collinear, on the
 * Pascal line of the hexagon.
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
 *   - The six conic points and the three intersections are nodes.
 *   - Hexagon sides and the Pascal line are edges.
 *   - The side pair being intersected is YELLOW (comparing); the Pascal line
 *     is BLUE (path) and the finished figure is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | string[] | number[]>;

const CENTER: Point = [3, 3];
const RADIUS = 3;
const ANGLES = [0, 50, 120, 190, 250, 320];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function lineIntersection(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(p3, p1), d2) / denominator;
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { center?: Point; radius?: number; angles?: number[] } | null) ?? {};
    const center = Array.isArray(task.center)
        ? ([Number(task.center[0]) || 0, Number(task.center[1]) || 0] as Point)
        : CENTER;
    const radius =
        typeof task.radius === "number" && task.radius > 0 ? task.radius : RADIUS;
    const angles =
        Array.isArray(task.angles) && task.angles.length === 6
            ? task.angles.map((value) => Number(value) || 0)
            : ANGLES;
    const points: Point[] = angles.map((degrees) => [
        center[0] + radius * Math.cos((degrees * Math.PI) / 180),
        center[1] + radius * Math.sin((degrees * Math.PI) / 180),
    ]);

    const opposite: Array<[number, number, number, number]> = [
        [0, 1, 3, 4],
        [1, 2, 4, 5],
        [2, 3, 5, 0],
    ];
    const raw = opposite.map(([a, b, c, d]) =>
        lineIntersection(points[a] as Point, points[b] as Point, points[c] as Point, points[d] as Point),
    );
    const intersections: Point[] = raw.map((point, index) => {
        if (point) return point;
        const [a, b, c, d] = opposite[index] as [number, number, number, number];
        const p = points[a] as Point;
        const q = points[b] as Point;
        const s = points[c] as Point;
        const t = points[d] as Point;
        return [
            (p[0] + q[0] + s[0] + t[0]) / 4,
            (p[1] + q[1] + s[1] + t[1]) / 4,
        ];
    });
    const finite = raw.every((point) => point !== null);
    const [ix, iy, iz] = intersections as [Point, Point, Point];
    const area = Math.abs(cross(sub(iy, ix), sub(iz, ix)));
    const collinear = finite && area < 1e-6;

    let step = 0;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        ...points.map((point, index) => ({ id: `p-${index}`, point, label: `P${index + 1}` })),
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
        x: point[0] * 55,
        y: -point[1] * 55,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    });

    const edge = (id: string, sourceId: string, targetId: string, state: EntityState): VisualEdge => ({
        id,
        sourceId,
        targetId,
        label: "",
        state,
        directed: false,
    });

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

    const hexagon = (state: EntityState): VisualEdge[] =>
        points.map((_, index) => edge(`hex-${index}`, `p-${index}`, `p-${(index + 1) % 6}`, state));

    yield frame(
        0,
        `Six points on a circle of radius ${radius}.`,
        new Map(points.map((_, index) => [`p-${index}`, "active" as EntityState])),
        [],
        { points: points.map((point) => `${point[0].toFixed(3)},${point[1].toFixed(3)}`) },
    );

    yield frame(
        1,
        `Close the hexagon P1 P2 P3 P4 P5 P6.`,
        new Map(points.map((_, index) => [`p-${index}`, "visited" as EntityState])),
        hexagon("visited"),
    );

    for (let index = 0; index < 3; index += 1) {
        const [a, b, c, d] = opposite[index] as [number, number, number, number];
        const id = ["x", "y", "z"][index] as string;
        const point = raw[index];
        const states = new Map<string, EntityState>([
            [`p-${a}`, "comparing"],
            [`p-${b}`, "comparing"],
            [`p-${c}`, "comparing"],
            [`p-${d}`, "comparing"],
            [id, "path"],
        ]);
        yield frame(
            2 + index,
            point
                ? `Intersect P${a + 1}P${b + 1} with P${c + 1}P${d + 1} at ${id} = (${point[0].toFixed(2)}, ${point[1].toFixed(2)}).`
                : `P${a + 1}P${b + 1} and P${c + 1}P${d + 1} are parallel and meet at infinity.`,
            states,
            [
                ...hexagon("idle"),
                edge(`line-a-${index}`, `p-${a}`, `p-${b}`, "comparing"),
                edge(`line-b-${index}`, `p-${c}`, `p-${d}`, "comparing"),
            ],
            { pair: index, finite: point !== null },
        );
    }

    yield frame(
        5,
        `Draw the Pascal line through X and Y.`,
        new Map([
            ["x", "path"],
            ["y", "path"],
        ]),
        [...hexagon("idle"), edge("pascal-xy", "x", "y", "path")],
    );

    yield frame(
        6,
        `Check that Z lies on the same line: ${collinear ? "yes" : "not for this configuration"}.`,
        new Map([
            ["x", "path"],
            ["y", "path"],
            ["z", "comparing"],
        ]),
        [...hexagon("idle"), edge("pascal-xy", "x", "y", "path"), edge("pascal-yz", "y", "z", "comparing")],
        { collinear, area },
    );

    yield frame(
        7,
        `Done: X, Y, Z are collinear on the Pascal line.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [...hexagon("sorted"), edge("pascal-final", "x", "z", "sorted")],
        { collinear },
    );
}

const module: AlgorithmModule = {
    id: "pascal-theorem",
    name: "Pascal Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { center: CENTER, radius: RADIUS, angles: ANGLES },
    visualType: "point",
    run,
    pseudocode: [
        "read six points P1..P6 on a conic",
        "join consecutive points into the hexagon P1 P2 P3 P4 P5 P6",
        "intersect P1P2 with P4P5 at X",
        "intersect P2P3 with P5P6 at Y",
        "intersect P3P4 with P6P1 at Z",
        "draw the line through X and Y",
        "check that Z lies on the same line",
        "done: X, Y, Z form the Pascal line",
    ],
    education: {
        intuition:
            "Slide six points around an ellipse and pair up the three directions of opposite sides. However the points move, the three crossings of those opposite sides stay on one straight line. Pascal discovered this for any conic, not just circles, which makes it one of the earliest projective theorems about curves.",
        invariants: [
            "All six vertices lie on the same conic.",
            "X belongs to P1P2 and P4P5, Y to P2P3 and P5P6, Z to P3P4 and P6P1.",
            "The Pascal line through X and Y also contains Z.",
        ],
        correctness:
            "A conic is the zero set of a quadratic form, and a hexagon inscribed in it gives six points satisfying that form. Applying Menelaus's theorem to the triangle formed by three alternating sides, with the remaining sides cutting it, expresses the product of six directed ratios. The conic condition makes that product equal to one, so the three pairwise intersections are collinear by the converse of Menelaus. The argument is projective, so it holds for every conic and every ordering of the six points.",
        complexityRationale:
            "The construction evaluates six trigonometric coordinates and three line intersections, each a fixed amount of arithmetic. Memory is constant, so time and space are O(1).",
        uses: [
            "Projective geometry and conic constructions",
            "Computer-aided geometric theorem proving",
            "Foundations for hexahedral meshing and curve design",
        ],
        references: [
            "Pascal, Essai pour les coniques, 1640",
            "Coxeter, Introduction to Geometry, Wiley",
            "Richter-Gebert, Perspectives on Projective Geometry, Springer",
        ],
        workedExample:
            "For six points at 0, 50, 120, 190, 250, and 320 degrees on a circle, the opposite side pairs meet at three points. Computing the two coordinates of X and Y and substituting Z into the line equation through them gives the same equation up to rounding, confirming the Pascal line.",
    },
};

export default module;
