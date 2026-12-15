/**
 * carnot-theorem.ts - Carnot's Theorem for a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a triangle with circumcenter O, circumradius R, and inradius r, the
 * signed distances from O to the three side lines add up to R + r:
 *
 *   d(BC) + d(CA) + d(AB) = R + r
 *
 * A distance is positive when O lies on the same side of the line as the
 * opposite vertex, which is the interior side for an acute triangle. When the
 * triangle is obtuse, O falls outside across the longest side and that term is
 * negative, so the identity still holds.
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
 *   - Triangle vertices, O, I, and the three perpendicular feet are nodes.
 *   - The circumcircle is BLUE (path) and the incircle is PINK (highlight).
 *   - The final frame is GREEN (sorted) and reports both sides of the identity.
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

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function midpoint(a: Point, b: Point): Point {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function circumcenter(a: Point, b: Point, c: Point): Point {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < 1e-12) return midpoint(a, b);
    const aa = a[0] * a[0] + a[1] * a[1];
    const bb = b[0] * b[0] + b[1] * b[1];
    const cc = c[0] * c[0] + c[1] * c[1];
    return [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
}

function footOfPerpendicular(p: Point, a: Point, b: Point): Point {
    const ab = sub(b, a);
    const denominator = ab[0] * ab[0] + ab[1] * ab[1];
    if (denominator < 1e-12) return a;
    const t = ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / denominator;
    return [a[0] + t * ab[0], a[1] + t * ab[1]];
}

/** Signed distance to the line through a and b, positive on the left. */
function signedDistance(p: Point, a: Point, b: Point): number {
    const length = distance(a, b);
    if (length < 1e-12) return 0;
    return cross(sub(b, a), sub(p, a)) / length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Point[] } | null) ?? {};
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

    let [a, b, c] = candidate;
    if (cross(sub(b, a), sub(c, a)) < 1e-9) {
        if (cross(sub(b, a), sub(c, a)) > -1e-9) {
            [a, b, c] = TRIANGLE;
        } else {
            [b, c] = [c, b];
        }
    }

    const sideA = distance(b, c);
    const sideB = distance(c, a);
    const sideC = distance(a, b);
    const area = cross(sub(b, a), sub(c, a)) / 2;
    const semiperimeter = (sideA + sideB + sideC) / 2;
    const R = (sideA * sideB * sideC) / (4 * area);
    const r = area / semiperimeter;
    const O = circumcenter(a, b, c);
    const I: Point = [
        (sideA * a[0] + sideB * b[0] + sideC * c[0]) / (sideA + sideB + sideC),
        (sideA * a[1] + sideB * b[1] + sideC * c[1]) / (sideA + sideB + sideC),
    ];

    const fa = footOfPerpendicular(O, b, c);
    const fb = footOfPerpendicular(O, c, a);
    const fc = footOfPerpendicular(O, a, b);
    const da = signedDistance(O, b, c);
    const db = signedDistance(O, c, a);
    const dc = signedDistance(O, a, b);
    const sum = da + db + dc;
    const expected = R + r;
    const error = Math.abs(sum - expected);

    const scale = 45;
    const definitions: Array<{ id: string; point: Point; label: string }> = [
        { id: "a", point: a, label: "A" },
        { id: "b", point: b, label: "B" },
        { id: "c", point: c, label: "C" },
        { id: "o", point: O, label: "O" },
        { id: "i", point: I, label: "I" },
        { id: "fa", point: fa, label: "Fa" },
        { id: "fb", point: fb, label: "Fb" },
        { id: "fc", point: fc, label: "Fc" },
    ];

    const circle = (
        prefix: string,
        center: Point,
        radius: number,
        state: EntityState,
    ): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const segments = 40;
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        for (let index = 0; index < segments; index += 1) {
            const angle = (2 * Math.PI * index) / segments;
            const x = center[0] + radius * Math.cos(angle);
            const y = center[1] + radius * Math.sin(angle);
            entities.push({
                id: `${prefix}-${index}`,
                type: "node" as const,
                label: "",
                value: [x, y],
                state,
                x: x * scale,
                y: -y * scale,
                width: 0,
                height: 0,
                metadata: { k: index },
            });
            edges.push({
                id: `${prefix}-e-${index}`,
                sourceId: `${prefix}-${index}`,
                targetId: `${prefix}-${(index + 1) % segments}`,
                label: "",
                state,
                directed: false,
            });
        }
        return { entities, edges };
    };

    const circumcircle = circle("circ", O, R, "path");
    const incircle = circle("inc", I, r, "highlight");

    let step = 0;
    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState>,
        extraEdges: VisualEdge[],
        showCircumcircle: boolean,
        showIncircle: boolean,
        meta: Meta = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = definitions.map((entry) => ({
            id: entry.id,
            type: "node" as const,
            label: entry.label,
            value: entry.point,
            state: states.get(entry.id) ?? "unvisited",
            x: entry.point[0] * scale,
            y: -entry.point[1] * scale,
            width: 0,
            height: 0,
            metadata: { x: entry.point[0], y: entry.point[1] },
        }));
        const edges: VisualEdge[] = [...extraEdges];
        if (showCircumcircle) {
            entities.push(...circumcircle.entities);
            edges.push(...circumcircle.edges);
        }
        if (showIncircle) {
            entities.push(...incircle.entities);
            edges.push(...incircle.edges);
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    const triangleEdges = (state: EntityState): VisualEdge[] => [
        { id: "ab", sourceId: "a", targetId: "b", label: sideC.toFixed(3), state, directed: false },
        { id: "bc", sourceId: "b", targetId: "c", label: sideA.toFixed(3), state, directed: false },
        { id: "ca", sourceId: "c", targetId: "a", label: sideB.toFixed(3), state, directed: false },
    ];

    yield frame(
        0,
        "Triangle ABC with its circumcenter O and incenter I.",
        new Map([
            ["a", "active"],
            ["b", "active"],
            ["c", "active"],
        ]),
        triangleEdges("idle"),
        false,
        false,
    );

    yield frame(
        1,
        `Sides: a = BC = ${sideA.toFixed(4)}, b = CA = ${sideB.toFixed(4)}, c = AB = ${sideC.toFixed(4)}.`,
        new Map([
            ["a", "comparing"],
            ["b", "comparing"],
            ["c", "comparing"],
        ]),
        triangleEdges("active"),
        false,
        false,
        { sideA, sideB, sideC },
    );

    yield frame(
        2,
        `Area = ${area.toFixed(4)} and semiperimeter s = ${semiperimeter.toFixed(4)}.`,
        new Map([
            ["a", "visited"],
            ["b", "visited"],
            ["c", "visited"],
        ]),
        triangleEdges("idle"),
        false,
        false,
        { area, semiperimeter },
    );

    yield frame(
        3,
        `Circumradius R = abc / (4 * area) = ${R.toFixed(4)}.`,
        new Map([["o", "path"]]),
        triangleEdges("idle"),
        true,
        false,
        { R },
    );

    yield frame(
        4,
        `Inradius r = area / s = ${r.toFixed(4)}.`,
        new Map([
            ["o", "path"],
            ["i", "highlight"],
        ]),
        triangleEdges("idle"),
        true,
        true,
        { r },
    );

    yield frame(
        5,
        `Circumcenter O = (${O[0].toFixed(4)}, ${O[1].toFixed(4)}).`,
        new Map([["o", "comparing"]]),
        triangleEdges("idle"),
        true,
        true,
        { ox: O[0], oy: O[1] },
    );

    yield frame(
        6,
        `Incenter I = (${I[0].toFixed(4)}, ${I[1].toFixed(4)}).`,
        new Map([
            ["o", "path"],
            ["i", "comparing"],
        ]),
        triangleEdges("idle"),
        true,
        true,
        { ix: I[0], iy: I[1] },
    );

    yield frame(
        7,
        `Signed distances from O: BC ${da.toFixed(4)}, CA ${db.toFixed(4)}, AB ${dc.toFixed(4)}.`,
        new Map([
            ["o", "comparing"],
            ["fa", "comparing"],
            ["fb", "comparing"],
            ["fc", "comparing"],
        ]),
        [
            ...triangleEdges("idle"),
            { id: "o-fa", sourceId: "o", targetId: "fa", label: da.toFixed(3), state: "comparing", directed: false },
            { id: "o-fb", sourceId: "o", targetId: "fb", label: db.toFixed(3), state: "comparing", directed: false },
            { id: "o-fc", sourceId: "o", targetId: "fc", label: dc.toFixed(3), state: "comparing", directed: false },
        ],
        true,
        true,
        { da, db, dc },
    );

    yield frame(
        8,
        `Sum of distances = ${sum.toFixed(6)} versus R + r = ${expected.toFixed(6)}.`,
        new Map([
            ["o", "highlight"],
            ["i", "highlight"],
        ]),
        triangleEdges("idle"),
        true,
        true,
        { sum, expected, error },
    );

    yield frame(
        9,
        `Done: the signed distance sum matches R + r within ${error.toExponential(3)}.`,
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        triangleEdges("sorted"),
        true,
        true,
        { sum, expected, error },
    );
}

const module: AlgorithmModule = {
    id: "carnot-theorem",
    name: "Carnot's Theorem (Triangle)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: TRIANGLE },
    visualType: "point",
    run,
    pseudocode: [
        "read triangle ABC and orient it counterclockwise",
        "compute the side lengths a = BC, b = CA, c = AB",
        "area <- |AB x AC| / 2 and s <- (a + b + c) / 2",
        "R <- a b c / (4 area)",
        "r <- area / s",
        "O <- circumcenter of ABC",
        "I <- (a A + b B + c C) / (a + b + c)",
        "drop perpendiculars from O to the three sides and take signed lengths",
        "check that d(BC) + d(CA) + d(AB) equals R + r",
        "report the two values and their difference",
    ],
    education: {
        intuition:
            "The circumcenter is the point that sees all three vertices at the same distance R, and the incenter is the point at distance r from all three sides. Carnot's theorem says those two notions are linked: measuring how far the circumcenter sits from each side, with signs, always totals R plus r. Moving the triangle around changes the individual distances but not their signed sum.",
        invariants: [
            "Each signed distance is positive when O lies on the same side of the line as the opposite vertex.",
            "R = abc/(4K) and r = K/s for area K and semiperimeter s.",
            "The identity is invariant under rigid motions and scaling.",
        ],
        correctness:
            "Place the circumcenter at the origin. Each side line has equation n_i . p = h_i where n_i is the unit normal pointing toward the opposite vertex, so the signed distance from O is -h_i in the interior-positive convention. The incircle is tangent to all three lines, so n_i . I - h_i = r, hence h_i = n_i . I - r. Summing gives -(n_1 + n_2 + n_3) . I + 3r. For a triangle centered at the origin the inward normals satisfy n_1 + n_2 + n_3 = -I/R, so the sum is |OI|^2 / R + 3r. Euler's relation |OI|^2 = R^2 - 2Rr reduces this to R - 2r + 3r = R + r. The same sign convention keeps the argument valid for obtuse triangles, where one distance is negative.",
        complexityRationale:
            "The computation uses a fixed number of arithmetic operations: six distances, one cross product, a circumcenter solve of two linear equations, and three projections, so time and space are both O(1).",
        uses: [
            "Triangle geometry and inequality problems",
            "Validating circumcenter and incenter computations in CAD",
            "A coordinate-free sanity check for circle-fitting code",
        ],
        references: [
            "Carnot, L. N. M., Géométrie de position, Duprat, Paris, 1803",
            "Coxeter, H. S. M., and Greitzer, S. L., Geometry Revisited, MAA, 1967",
            "Mitrinović, D. S., Pečarić, J. E., and Volenec, V., Recent Advances in Triangle Inequalities, Kluwer",
        ],
        workedExample:
            "For the right triangle with legs 3 and 4 and hypotenuse 5, R = 2.5 and r = 1. The circumcenter is the midpoint of the hypotenuse, so its distance to the hypotenuse is 0, while its distances to the legs are 1.5 and 2. The signed sum is 3.5 = R + r.",
    },
};

export default module;
