/**
 * newton-gauss-line.ts - Newton-Gauss Line of a Complete Quadrilateral
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Four lines in general position meet in six points. Three pairs of points are
 * opposite: each pair shares no line. The three segments joining opposite
 * pairs are the diagonals of the complete quadrilateral, and their midpoints
 * are always collinear. That common line is the Newton-Gauss line, also called
 * the Newton line.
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
 *   - The four lines are drawn between their defining endpoints.
 *   - The six intersection points are BLUE (visited).
 *   - The three diagonal midpoints are YELLOW (comparing).
 *   - The Newton-Gauss line is GREEN (sorted) in the final frame.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];
type Meta = Record<string, number | string | boolean | number[] | string[]>;

const DEFAULT_LINES: Array<[Point, Point]> = [
    [
        [-6, -2],
        [6, 4],
    ],
    [
        [-6, 7.8],
        [6, -1.8],
    ],
    [
        [-6, -3.2],
        [6, -0.8],
    ],
    [
        [-6, 1.4],
        [6, -3.4],
    ],
];

function sub(a: Point, b: Point): Point {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Point, b: Point): number {
    return a[0] * b[1] - a[1] * b[0];
}

function midpoint(a: Point, b: Point): Point {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function average(points: Point[]): Point {
    const count = Math.max(1, points.length);
    return [
        points.reduce((sum, point) => sum + point[0], 0) / count,
        points.reduce((sum, point) => sum + point[1], 0) / count,
    ];
}

function lineIntersection(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
    const d1 = sub(p2, p1);
    const d2 = sub(p4, p3);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(p3, p1), d2) / denominator;
    return [p1[0] + t * d1[0], p1[1] + t * d1[1]];
}

function parseLines(raw: unknown): Array<[Point, Point]> {
    if (!Array.isArray(raw) || raw.length !== 4) return DEFAULT_LINES;
    const lines: Array<[Point, Point]> = [];
    for (const entry of raw) {
        if (!Array.isArray(entry) || entry.length !== 2) return DEFAULT_LINES;
        const first = entry[0];
        const second = entry[1];
        if (!Array.isArray(first) || !Array.isArray(second)) return DEFAULT_LINES;
        const p: Point = [Number(first[0]), Number(first[1])];
        const q: Point = [Number(second[0]), Number(second[1])];
        if (![p[0], p[1], q[0], q[1]].every((value) => Number.isFinite(value))) {
            return DEFAULT_LINES;
        }
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9) return DEFAULT_LINES;
        lines.push([p, q]);
    }
    return lines;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { lines?: number[][][] } | null) ?? {};
    const lines = parseLines(task.lines);

    const pairs: Array<[number, number]> = [
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 2],
        [1, 3],
        [2, 3],
    ];
    const vertices = new Map<string, Point>();
    let degenerate = false;
    for (const [i, j] of pairs) {
        const first = lines[i] as [Point, Point];
        const second = lines[j] as [Point, Point];
        const hit = lineIntersection(first[0], first[1], second[0], second[1]);
        if (hit) {
            vertices.set(`v${i}${j}`, hit);
        } else {
            degenerate = true;
            vertices.set(`v${i}${j}`, average([first[0], first[1], second[0], second[1]]));
        }
    }

    const vertex = (key: string): Point => vertices.get(key) ?? [0, 0];
    const diagonalPairs: Array<[string, string]> = [
        ["v01", "v23"],
        ["v02", "v13"],
        ["v03", "v12"],
    ];
    const midpoints = diagonalPairs.map(([first, second]) =>
        midpoint(vertex(first), vertex(second)),
    );
    const [m0, m1, m2] = midpoints as [Point, Point, Point];
    const determinant = cross(sub(m1, m0), sub(m2, m0));
    const span = Math.max(
        1,
        Math.hypot(m1[0] - m0[0], m1[1] - m0[1]),
        Math.hypot(m2[0] - m0[0], m2[1] - m0[1]),
    );
    const collinear = Math.abs(determinant) < 1e-6 * span * span;

    const scale = 45;
    const definitions: Array<{ id: string; point: Point; label: string }> = [];
    lines.forEach(([p, q], index) => {
        definitions.push({ id: `l${index}a`, point: p, label: "" });
        definitions.push({ id: `l${index}b`, point: q, label: "" });
    });
    for (const [i, j] of pairs) {
        definitions.push({ id: `v${i}${j}`, point: vertex(`v${i}${j}`), label: `${i}${j}` });
    }
    midpoints.forEach((point, index) => {
        definitions.push({ id: `m${index}`, point, label: `M${index + 1}` });
    });

    let step = 0;
    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState>,
        edges: VisualEdge[],
        meta: Meta = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: definitions.map(
            (entry): VisualEntity => ({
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
            }),
        ),
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const lineEdge = (index: number, state: EntityState): VisualEdge => ({
        id: `line-${index}`,
        sourceId: `l${index}a`,
        targetId: `l${index}b`,
        label: `L${index + 1}`,
        state,
        directed: false,
    });

    const shownLines = (count: number, state: EntityState): VisualEdge[] =>
        Array.from({ length: count }, (_, index) => lineEdge(index, state));

    yield frame(
        0,
        "Four lines in general position define a complete quadrilateral.",
        new Map([
            ["l0a", "active"],
            ["l0b", "active"],
            ["l1a", "active"],
            ["l1b", "active"],
            ["l2a", "active"],
            ["l2b", "active"],
            ["l3a", "active"],
            ["l3b", "active"],
        ]),
        [],
        { lines: lines.length },
    );

    for (let index = 0; index < 4; index += 1) {
        yield frame(
            index + 1,
            `Draw line L${index + 1}.`,
            new Map([
                [`l${index}a`, "comparing"],
                [`l${index}b`, "comparing"],
            ]),
            shownLines(index + 1, "active"),
            { drawn: index + 1 },
        );
    }

    yield frame(
        5,
        "The four lines meet in six points, three opposite pairs.",
        new Map(
            pairs.map(([i, j]) => [`v${i}${j}`, "visited" as EntityState] as [string, EntityState]),
        ),
        shownLines(4, "idle"),
        { vertices: pairs.length, degenerate },
    );

    const diagonalEdges: VisualEdge[] = diagonalPairs.map(([first, second], index) => ({
        id: `diag-${index}`,
        sourceId: first,
        targetId: second,
        label: "",
        state: "highlight",
        directed: false,
    }));

    yield frame(
        6,
        "Join each opposite pair: three diagonals of the complete quadrilateral.",
        new Map([
            ...pairs.map(([i, j]) => [`v${i}${j}`, "visited" as EntityState] as [string, EntityState]),
            ["m0", "highlight"],
            ["m1", "highlight"],
            ["m2", "highlight"],
        ]),
        [...shownLines(4, "idle"), ...diagonalEdges],
        { diagonals: diagonalPairs.length },
    );

    yield frame(
        7,
        `Take the midpoint of each diagonal: M1, M2, M3.`,
        new Map([
            ["m0", "comparing"],
            ["m1", "comparing"],
            ["m2", "comparing"],
        ]),
        [...shownLines(4, "idle"), ...diagonalEdges],
        { midpoints: [m0[0], m0[1], m1[0], m1[1], m2[0], m2[1]] },
    );

    const newtonEdges: VisualEdge[] = [
        {
            id: "newton-0",
            sourceId: "m0",
            targetId: "m1",
            label: "",
            state: "sorted",
            directed: false,
        },
        {
            id: "newton-1",
            sourceId: "m1",
            targetId: "m2",
            label: "",
            state: "sorted",
            directed: false,
        },
    ];

    yield frame(
        8,
        `Check collinearity: the determinant of the midpoints is ${determinant.toExponential(3)}.`,
        new Map([
            ["m0", "comparing"],
            ["m1", "comparing"],
            ["m2", "comparing"],
        ]),
        [...shownLines(4, "idle"), ...diagonalEdges, ...newtonEdges],
        { determinant, collinear },
    );

    yield frame(
        9,
        collinear
            ? "Done: the three diagonal midpoints lie on the Newton-Gauss line."
            : "Done: rounding or a degenerate input moved the midpoints off the line.",
        new Map(definitions.map((entry) => [entry.id, "sorted" as EntityState])),
        [...shownLines(4, "sorted"), ...diagonalEdges, ...newtonEdges],
        { determinant, collinear, degenerate },
    );
}

const module: AlgorithmModule = {
    id: "newton-gauss-line",
    name: "Newton-Gauss Line",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { lines: DEFAULT_LINES },
    visualType: "point",
    run,
    pseudocode: [
        "read four lines, each given by two points",
        "draw line L1",
        "draw line L2",
        "draw line L3",
        "draw line L4",
        "compute the six pairwise intersection points",
        "pair opposite vertices into three diagonals",
        "take the midpoint of each diagonal",
        "check that the three midpoints are collinear",
        "report the Newton-Gauss line through them",
    ],
    education: {
        intuition:
            "A complete quadrilateral is what four lines produce when you record every crossing: six points and three natural diagonals joining opposite corners. The surprise is that the three diagonal midpoints always line up, no matter how the four lines are placed. It is a statement about midpoints, so it survives any affine distortion of the picture.",
        invariants: [
            "Every pair of the four lines meets in exactly one vertex (in general position).",
            "The three diagonals join vertices that share no line.",
            "Midpoints and collinearity are preserved by affine transformations.",
        ],
        correctness:
            "Affine maps preserve midpoints and collinearity, so it is enough to prove the claim for one convenient placement. Send three of the lines to the coordinate axes and x + y = 1, and write the fourth as u x + v y = 1. The six vertices are then simple rational expressions in u and v. Computing the three diagonal midpoints and taking the determinant of two difference vectors gives an expression that cancels identically to zero. Since every non-degenerate configuration can be moved to this normal form, the midpoints are collinear in general.",
        complexityRationale:
            "The construction uses a fixed number of line intersections, six midpoint averages, and one 2 by 2 determinant, so time and space are both O(1).",
        uses: [
            "Projective geometry and complete-quadrilateral configurations",
            "Computer vision vanishing-point and line-cluster analysis",
            "A worked example of affine-invariant reasoning",
        ],
        references: [
            "Coxeter, H. S. M., Projective Geometry, Blaisdell, 1964",
            "Ostermann, A., and Wanner, G., Geometry by Its History, Springer, 2012",
            "Newton, I., Principia Mathematica, Book I, Lemma XXV, 1687",
        ],
        workedExample:
            "For the four default lines, the six intersections group into three diagonals. Their midpoints all lie on one line, and the determinant of the midpoint differences is zero up to floating-point rounding.",
    },
};

export default module;
