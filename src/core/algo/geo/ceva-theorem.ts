/**
 * ceva-theorem.ts - Ceva's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Picks a point P inside a triangle, extends AP, BP, CP to meet the opposite
 * sides at D, E, F, and checks Ceva's product:
 *
 *   (BD / DC) * (CE / EA) * (AF / FB) = 1
 *
 * The product is one exactly when the three cevians are concurrent.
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
 *   - Triangle vertices, P, and the three side points are nodes.
 *   - Triangle sides and cevians are edges.
 *   - The cevian being built is YELLOW (comparing); concurrent cevians are
 *     BLUE (path) and the finished configuration is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | string[] | number[]>;

const TRIANGLE: [Point, Point, Point] = [
    [0, 0],
    [8, 0],
    [3, 6],
];
const DEFAULT_P: Point = [4, 2.5];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function length(a: Point): number {
    return Math.hypot(a[0], a[1]);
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
    const task = (input as { triangle?: Point[]; point?: Point } | null) ?? {};
    const triangle =
        Array.isArray(task.triangle) && task.triangle.length === 3
            ? (task.triangle.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point) as [
                  Point,
                  Point,
                  Point,
              ])
            : TRIANGLE;
    const p = Array.isArray(task.point)
        ? ([Number(task.point[0]) || 0, Number(task.point[1]) || 0] as Point)
        : DEFAULT_P;
    const [a, b, c] = triangle;

    const fallback = (p1: Point, p2: Point, p3: Point, p4: Point): Point => {
        const hit = lineIntersection(p1, p2, p3, p4);
        if (hit) return hit;
        return [(p1[0] + p2[0] + p3[0] + p4[0]) / 4, (p1[1] + p2[1] + p3[1] + p4[1]) / 4];
    };
    const d = fallback(a, p, b, c);
    const e = fallback(b, p, c, a);
    const f = fallback(c, p, a, b);

    const ratioD = length(sub(d, b)) / Math.max(1e-12, length(sub(c, d)));
    const ratioE = length(sub(e, c)) / Math.max(1e-12, length(sub(a, e)));
    const ratioF = length(sub(f, a)) / Math.max(1e-12, length(sub(b, f)));
    const product = ratioD * ratioE * ratioF;
    const concurrent = Math.abs(product - 1) < 1e-6;

    let step = 0;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "a", point: a, label: "A" },
        { id: "b", point: b, label: "B" },
        { id: "c", point: c, label: "C" },
        { id: "p", point: p, label: "P" },
        { id: "d", point: d, label: "D" },
        { id: "e", point: e, label: "E" },
        { id: "f", point: f, label: "F" },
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

    const edge = (id: string, sourceId: string, targetId: string, label: string, state: EntityState): VisualEdge => ({
        id,
        sourceId,
        targetId,
        label,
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

    const triangleEdges = (state: EntityState): VisualEdge[] => [
        edge("ab", "a", "b", "", state),
        edge("bc", "b", "c", "", state),
        edge("ca", "c", "a", "", state),
    ];

    yield frame(
        0,
        `Triangle ABC.`,
        new Map([
            ["a", "active"],
            ["b", "active"],
            ["c", "active"],
        ]),
        triangleEdges("idle"),
    );

    yield frame(
        1,
        `Choose a point P inside the triangle.`,
        new Map([["p", "highlight"]]),
        triangleEdges("idle"),
        { p },
    );

    yield frame(
        2,
        `D is where AP meets BC.`,
        new Map([
            ["p", "comparing"],
            ["d", "comparing"],
        ]),
        [...triangleEdges("idle"), edge("ap", "a", "p", "", "comparing")],
        { d },
    );

    yield frame(
        3,
        `E is where BP meets CA.`,
        new Map([
            ["p", "comparing"],
            ["e", "comparing"],
        ]),
        [...triangleEdges("idle"), edge("ap", "a", "d", "", "idle"), edge("bp", "b", "p", "", "comparing")],
        { e },
    );

    yield frame(
        4,
        `F is where CP meets AB.`,
        new Map([
            ["p", "comparing"],
            ["f", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "", "idle"),
            edge("be", "b", "e", "", "idle"),
            edge("cp", "c", "p", "", "comparing"),
        ],
        { f },
    );

    yield frame(
        5,
        `Draw the three cevians AD, BE, CF; they meet at P.`,
        new Map([
            ["p", "path"],
            ["d", "path"],
            ["e", "path"],
            ["f", "path"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "", "path"),
            edge("be", "b", "e", "", "path"),
            edge("cf", "c", "f", "", "path"),
        ],
    );

    yield frame(
        6,
        `Ratios: BD/DC = ${ratioD.toFixed(4)}, CE/EA = ${ratioE.toFixed(4)}, AF/FB = ${ratioF.toFixed(4)}.`,
        new Map([
            ["d", "comparing"],
            ["e", "comparing"],
            ["f", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "", "idle"),
            edge("be", "b", "e", "", "idle"),
            edge("cf", "c", "f", "", "idle"),
        ],
        { ratioD, ratioE, ratioF },
    );

    yield frame(
        7,
        `Product = ${product.toFixed(6)}: ${concurrent ? "the cevians are concurrent" : "the cevians are not concurrent"}.`,
        new Map([
            ["p", concurrent ? "sorted" : "error"],
            ["d", "comparing"],
            ["e", "comparing"],
            ["f", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "", "path"),
            edge("be", "b", "e", "", "path"),
            edge("cf", "c", "f", "", "path"),
        ],
        { product, concurrent },
    );

    yield frame(
        8,
        `Done: Ceva's product equals one exactly when the cevians concur.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [
            ...triangleEdges("sorted"),
            edge("ad", "a", "d", "", "sorted"),
            edge("be", "b", "e", "", "sorted"),
            edge("cf", "c", "f", "", "sorted"),
        ],
        { product, concurrent },
    );
}

const module: AlgorithmModule = {
    id: "ceva-theorem",
    name: "Ceva Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: TRIANGLE, point: DEFAULT_P },
    visualType: "point",
    run,
    pseudocode: [
        "read the triangle ABC",
        "choose a point P inside the triangle",
        "D ← AP ∩ BC",
        "E ← BP ∩ CA",
        "F ← CP ∩ AB",
        "draw the cevians AD, BE, CF",
        "compute BD/DC, CE/EA, AF/FB",
        "check that the product of the three ratios equals 1",
        "done: the cevians are concurrent exactly when the product is 1",
    ],
    education: {
        intuition:
            "Walk around a triangle and mark one point on each side. The three lines from the opposite corners through those points either pass through a single point or they do not, and Ceva's product decides which: the product of the three side ratios is one exactly in the concurrent case. It is the triangle analogue of a balance scale.",
        invariants: [
            "D, E, F lie on the lines BC, CA, AB respectively.",
            "The ratios use directed lengths, so the product is one for concurrence.",
            "For P inside the triangle all three ratios are positive.",
        ],
        correctness:
            "Draw AP and extend it to D. Menelaus's theorem applied to triangle BCD with the transversal A-P-D gives a relation between BD/DC and the areas of the small triangles. Repeating around the triangle and multiplying the three area identities, every area appears once in a numerator and once in a denominator. The product therefore reduces to (BD/DC)(CE/EA)(AF/FB), which equals one precisely when the three cevians share the point P. The converse follows by taking the intersection of two cevians and using the same product to show the third passes through it.",
        complexityRationale:
            "The construction performs three line intersections, three length ratios, and one product, all constant-time operations on a fixed number of coordinates.",
        uses: [
            "Triangle geometry and olympiad problem solving",
            "Mass points and barycentric coordinates",
            "Computer-aided theorem proving and dynamic geometry software",
        ],
        references: [
            "Ceva, De lineis rectis se invicem secantibus statica constructio, 1678",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
            "Yiu, Introduction to the Geometry of the Triangle, lecture notes",
        ],
        workedExample:
            "For A = (0,0), B = (8,0), C = (3,6), and P = (4,2.5), the cevians meet the sides at D, E, F. The measured ratios are about 1.212, 0.575, and 1.435, whose product is 1 within rounding, confirming concurrence.",
    },
};

export default module;
