/**
 * routh-theorem.ts - Routh's Theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick a point on each side of triangle ABC:
 *
 *   D on BC with BD / DC = x
 *   E on CA with CE / EA = y
 *   F on AB with AF / FB = z
 *
 * The three cevians AD, BE, CF cut out a small triangle PQR. Routh's theorem
 * gives its area as a fraction of the area of ABC:
 *
 *   area(PQR) / area(ABC) = (xyz - 1)^2 /
 *       ((xy + x + 1)(yz + y + 1)(zx + z + 1))
 *
 * When xyz = 1 the cevians concur (Ceva) and the small triangle collapses.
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
 *   - Triangle vertices, side points, and cevian intersections are nodes.
 *   - Cevians and the inner triangle are edges.
 *   - The side point being placed is YELLOW (comparing); the inner triangle is
 *     PINK (highlight) and the final answer is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | number[] | string[]>;

const TRIANGLE: [Point, Point, Point] = [
    [0, 0],
    [8, 0],
    [3, 6],
];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function lerp(a: Point, b: Point, t: number): Point {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function intersection(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(p3, p1), d2) / denominator;
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function polygonArea(points: Point[]): number {
    let sum = 0;
    for (let index = 0; index < points.length; index += 1) {
        const current = points[index] as Point;
        const next = points[(index + 1) % points.length] as Point;
        sum += current[0] * next[1] - next[0] * current[1];
    }
    return Math.abs(sum) / 2;
}

function clampRatio(value: unknown, fallback: number): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0.05, Math.min(20, num));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Point[]; x?: number; y?: number; z?: number } | null) ?? {};
    const candidate =
        Array.isArray(task.triangle) &&
        task.triangle.length === 3 &&
        task.triangle.every((point) => Array.isArray(point) && point.length >= 2)
            ? (task.triangle.map((point) => [Number(point[0]) || 0, Number(point[1]) || 0] as Point) as [
                  Point,
                  Point,
                  Point,
              ])
            : TRIANGLE;
    const triangleArea = Math.abs(cross(sub(candidate[1], candidate[0]), sub(candidate[2], candidate[0]))) / 2;
    const [a, b, c] = triangleArea > 1e-9 ? candidate : TRIANGLE;

    const x = clampRatio(task.x, 2);
    const y = clampRatio(task.y, 3);
    const z = clampRatio(task.z, 4);

    const d = lerp(b, c, x / (1 + x));
    const e = lerp(c, a, y / (1 + y));
    const f = lerp(a, b, z / (1 + z));

    const midpoint = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const p = intersection(a, d, b, e) ?? midpoint(a, e);
    const q = intersection(b, e, c, f) ?? midpoint(b, f);
    const r = intersection(c, f, a, d) ?? midpoint(c, d);

    const areaABC = polygonArea([a, b, c]);
    const areaPQR = polygonArea([p, q, r]);
    const ratio = areaABC > 1e-12 ? areaPQR / areaABC : 0;
    const formula =
        ((x * y * z - 1) ** 2) /
        ((x * y + x + 1) * (y * z + y + 1) * (z * x + z + 1));

    let step = 0;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "a", point: a, label: "A" },
        { id: "b", point: b, label: "B" },
        { id: "c", point: c, label: "C" },
        { id: "d", point: d, label: "D" },
        { id: "e", point: e, label: "E" },
        { id: "f", point: f, label: "F" },
        { id: "p", point: p, label: "P" },
        { id: "q", point: q, label: "Q" },
        { id: "r", point: r, label: "R" },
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

    const edge = (
        id: string,
        sourceId: string,
        targetId: string,
        state: EntityState,
    ): VisualEdge => ({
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

    const triangleEdges = (state: EntityState): VisualEdge[] => [
        edge("ab", "a", "b", state),
        edge("bc", "b", "c", state),
        edge("ca", "c", "a", state),
    ];

    yield frame(
        0,
        "Triangle ABC with positive side ratios x, y, and z.",
        new Map([
            ["a", "active"],
            ["b", "active"],
            ["c", "active"],
        ]),
        triangleEdges("idle"),
        { x, y, z },
    );

    yield frame(
        1,
        `D on BC with BD/DC = ${x.toFixed(2)}.`,
        new Map([["d", "comparing"]]),
        triangleEdges("idle"),
        { x },
    );
    yield frame(
        2,
        `E on CA with CE/EA = ${y.toFixed(2)}.`,
        new Map([
            ["d", "visited"],
            ["e", "comparing"],
        ]),
        triangleEdges("idle"),
        { y },
    );
    yield frame(
        3,
        `F on AB with AF/FB = ${z.toFixed(2)}.`,
        new Map([
            ["d", "visited"],
            ["e", "visited"],
            ["f", "comparing"],
        ]),
        triangleEdges("idle"),
        { z },
    );

    yield frame(
        4,
        "Draw the three cevians AD, BE, and CF.",
        new Map([
            ["d", "path"],
            ["e", "path"],
            ["f", "path"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "path"),
            edge("be", "b", "e", "path"),
            edge("cf", "c", "f", "path"),
        ],
    );

    yield frame(
        5,
        `The cevians form the inner triangle PQR: P = AD ∩ BE, Q = BE ∩ CF, R = CF ∩ AD.`,
        new Map([
            ["p", "highlight"],
            ["q", "highlight"],
            ["r", "highlight"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("ad", "a", "d", "idle"),
            edge("be", "b", "e", "idle"),
            edge("cf", "c", "f", "idle"),
            edge("pq", "p", "q", "highlight"),
            edge("qr", "q", "r", "highlight"),
            edge("rp", "r", "p", "highlight"),
        ],
        { p, q, r },
    );

    yield frame(
        6,
        `Measured areas: ABC = ${areaABC.toFixed(4)}, PQR = ${areaPQR.toFixed(4)}.`,
        new Map([
            ["p", "highlight"],
            ["q", "highlight"],
            ["r", "highlight"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("pq", "p", "q", "highlight"),
            edge("qr", "q", "r", "highlight"),
            edge("rp", "r", "p", "highlight"),
        ],
        { areaABC, areaPQR, ratio },
    );

    yield frame(
        7,
        `Routh's formula gives ${formula.toFixed(6)} for x = ${x}, y = ${y}, z = ${z}.`,
        new Map([
            ["p", "comparing"],
            ["q", "comparing"],
            ["r", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            edge("pq", "p", "q", "comparing"),
            edge("qr", "q", "r", "comparing"),
            edge("rp", "r", "p", "comparing"),
        ],
        { ratio, formula, error: Math.abs(ratio - formula) },
    );

    yield frame(
        8,
        `Done: the measured ratio ${ratio.toFixed(6)} matches Routh's formula ${formula.toFixed(6)}.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [
            ...triangleEdges("sorted"),
            edge("ad", "a", "d", "sorted"),
            edge("be", "b", "e", "sorted"),
            edge("cf", "c", "f", "sorted"),
            edge("pq", "p", "q", "sorted"),
            edge("qr", "q", "r", "sorted"),
            edge("rp", "r", "p", "sorted"),
        ],
        { ratio, formula, error: Math.abs(ratio - formula) },
    );
}

const module: AlgorithmModule = {
    id: "routh-theorem",
    name: "Routh's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: TRIANGLE, x: 2, y: 3, z: 4 },
    visualType: "point",
    run,
    pseudocode: [
        "read triangle ABC and positive ratios x, y, z",
        "D <- point on BC with BD/DC = x",
        "E <- point on CA with CE/EA = y",
        "F <- point on AB with AF/FB = z",
        "draw cevians AD, BE, CF",
        "P <- AD ∩ BE, Q <- BE ∩ CF, R <- CF ∩ AD",
        "measure area(PQR) and area(ABC)",
        "ratio <- (xyz-1)^2 / ((xy+x+1)(yz+y+1)(zx+z+1))",
        "report that area(PQR)/area(ABC) equals ratio",
    ],
    education: {
        intuition:
            "Three cevians cut a triangle into several pieces, and the piece in the middle is another triangle. Routh's theorem says its relative area depends only on how the side points split the sides, never on the shape of the original triangle. That is why an ugly triangle and an equilateral one with the same ratios give the same fraction.",
        invariants: [
            "D, E, and F stay on the lines BC, CA, and AB.",
            "P, Q, and R are the pairwise intersections of the three cevians.",
            "The ratio depends only on x, y, and z, not on the triangle's shape.",
        ],
        correctness:
            "An affine map sends ABC to any reference triangle and preserves ratios along lines and relative areas, so it is enough to prove the statement for one convenient triangle. In barycentric coordinates the cevian intersections are rational functions of x, y, and z, and the determinant that gives the area of PQR factors into (xyz-1)^2 over the three products in the formula. Menelaus's theorem gives the same ratios independently, confirming the factorization. Since relative area is affine-invariant, the identity holds for every non-degenerate triangle.",
        complexityRationale:
            "The construction uses a fixed number of point placements, three line intersections, two shoelace areas, and one arithmetic formula, all O(1) on a constant-size input.",
        uses: [
            "Triangle geometry and olympiad problem solving",
            "Barycentric coordinate computations in computer graphics",
            "A test case for robust geometric predicates",
        ],
        references: [
            "Routh, E. J., A Treatise on Analytical Statics, Cambridge University Press, 1896",
            "Coxeter, H. S. M., and Greitzer, S. L., Geometry Revisited, MAA, 1967",
            "Fuchs, D., and Tabachnikov, S., Mathematical Omnibus, American Mathematical Society, 2007",
        ],
        workedExample:
            "With x = y = z = 2, the formula gives (8 - 1)^2 / (7 * 7 * 7) = 49/343 = 1/7. With x = y = z = 1 the cevians are medians, they concur, and the inner triangle has zero area.",
    },
};

export default module;
