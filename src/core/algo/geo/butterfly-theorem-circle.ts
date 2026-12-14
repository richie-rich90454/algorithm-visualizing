/**
 * butterfly-theorem-circle.ts - The butterfly theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Let M be the midpoint of a chord AB of a circle. Draw two more chords CD and
 * EF through M. The segments DE and CF meet AB again at P and Q. The butterfly
 * theorem says M is also the midpoint of PQ:
 *
 *   P + Q = 2 M
 *
 * The module intersects each chord line with the circle, forms the two
 * cross-segments, intersects them with AB, and measures MP and MQ.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the intersections, plus O(K) for the circle outline
 *   Space: O(K) for the displayed outline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The circle and chord AB are BLUE.
 *   - The chord being drawn is YELLOW (comparing).
 *   - The cross-segment and its intersection point are PINK (highlight).
 *   - The final midpoint equality is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result holds for any two chords through M.
 *   - A chord through the center makes the construction symmetric.
 *   - Tangent or parallel chords are detected instead of dividing by zero.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 26;
const CIRCLE_SAMPLES = 40;
const EPS = 1e-9;

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function add(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function scale(a: Pt, k: number): Pt {
    return [a[0] * k, a[1] * k];
}

function dot(a: Pt, b: Pt): number {
    return a[0] * b[0] + a[1] * b[1];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function chord(halfWidth: number, m: number): [Pt, Pt] {
    return [
        [-halfWidth, m],
        [halfWidth, m],
    ];
}

function lineCircle(radius: number, m: number, slope: number): [Pt, Pt] | null {
    const d: Pt = [1, slope];
    const b = m * slope;
    const aa = dot(d, d);
    const cc = m * m - radius * radius;
    const disc = b * b - aa * cc;
    if (disc <= EPS) return null;
    const root = Math.sqrt(disc);
    const s1 = (-b + root) / aa;
    const s2 = (-b - root) / aa;
    const base: Pt = [0, m];
    return [add(base, scale(d, s1)), add(base, scale(d, s2))];
}

function horizontalIntersection(u: Pt, v: Pt, y: number): Pt | null {
    const dy = v[1] - u[1];
    if (Math.abs(dy) < EPS) return null;
    const t = (y - u[1]) / dy;
    return [u[0] + t * (v[0] - u[0]), y];
}

function pointNode(id: string, p: Pt, state: EntityState, label: string, kind: string): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * SCALE,
        y: -p[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { kind, px: p[0], py: p[1] },
    };
}

function segment(id: string, sourceId: string, targetId: string, state: EntityState): VisualEdge {
    return { id, sourceId, targetId, label: "", state, directed: false };
}

function circlePoints(radius: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < CIRCLE_SAMPLES; i += 1) {
        const angle = (2 * Math.PI * i) / CIRCLE_SAMPLES;
        points.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
    }
    return points;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { radius?: number; offset?: number; slope1?: number; slope2?: number } | null) ?? {};
    const radius = typeof task.radius === "number" && task.radius > 0 ? task.radius : 5;
    const m = typeof task.offset === "number" && Math.abs(task.offset) < radius ? task.offset : 2;
    const slope1 = typeof task.slope1 === "number" ? task.slope1 : 1.2;
    const slope2 = typeof task.slope2 === "number" ? task.slope2 : -0.7;

    const half = Math.sqrt(Math.max(0, radius * radius - m * m));
    const [A, B] = chord(half, m);
    const M: Pt = [0, m];
    const outline = circlePoints(radius);

    const first = lineCircle(radius, m, slope1);
    const second = lineCircle(radius, m, slope2);

    let step = 0;
    const baseEntities = (): VisualEntity[] => [
        ...outline.map((p, i) => pointNode(`circle-p-${i}`, p, "path", "", "circle")),
        pointNode("A", A, "active", "A", "chord-end"),
        pointNode("B", B, "active", "B", "chord-end"),
        pointNode("M", M, "sorted", "M", "midpoint"),
    ];
    const baseEdges = (): VisualEdge[] => [
        ...outline.map((_, i) => segment(`circle-e-${i}`, `circle-p-${i}`, `circle-p-${(i + 1) % CIRCLE_SAMPLES}`, "path")),
        segment("AB", "A", "B", "active"),
    ];

    const emit = (
        description: string,
        line: number,
        extra: VisualEntity[],
        extraEdges: VisualEdge[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...baseEntities(), ...extra],
        edges: [...baseEdges(), ...extraEdges],
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield emit(`Circle radius ${radius}, chord AB at y = ${m}, midpoint M = (0, ${m}).`, 0, [], [], {
        radius,
        offset: m,
    });

    if (!first || !second) {
        yield emit("One of the lines is tangent to the circle, so the butterfly construction is degenerate.", 0, [], [], {
            degenerate: true,
        });
        return;
    }

    const [C, D] = first;
    const [E, F] = second;

    yield emit(
        `Chord CD through M: C = (${C[0].toFixed(3)}, ${C[1].toFixed(3)}), D = (${D[0].toFixed(3)}, ${D[1].toFixed(3)}).`,
        1,
        [
            pointNode("C", C, "comparing", "C", "chord-end"),
            pointNode("D", D, "comparing", "D", "chord-end"),
        ],
        [segment("CD", "C", "D", "comparing")],
        { chord1: [C[0], C[1], D[0], D[1]] },
    );

    yield emit(
        `Chord EF through M: E = (${E[0].toFixed(3)}, ${E[1].toFixed(3)}), F = (${F[0].toFixed(3)}, ${F[1].toFixed(3)}).`,
        2,
        [
            pointNode("C", C, "idle", "C", "chord-end"),
            pointNode("D", D, "idle", "D", "chord-end"),
            pointNode("E", E, "comparing", "E", "chord-end"),
            pointNode("F", F, "comparing", "F", "chord-end"),
        ],
        [segment("CD", "C", "D", "idle"), segment("EF", "E", "F", "comparing")],
        { chord2: [E[0], E[1], F[0], F[1]] },
    );

    const P = horizontalIntersection(D, E, m);
    yield emit(
        P
            ? `Segment DE meets AB at P = (${P[0].toFixed(3)}, ${P[1].toFixed(3)}).`
            : "Segment DE is parallel to AB, so P is at infinity.",
        3,
        [
            pointNode("C", C, "idle", "C", "chord-end"),
            pointNode("D", D, "active", "D", "chord-end"),
            pointNode("E", E, "active", "E", "chord-end"),
            pointNode("F", F, "idle", "F", "chord-end"),
            ...(P ? [pointNode("P", P, "highlight", "P", "intersection")] : []),
        ],
        [segment("CD", "C", "D", "idle"), segment("EF", "E", "F", "idle"), segment("DE", "D", "E", "highlight")],
        { P: P ?? [Number.NaN, Number.NaN] },
    );

    const Q = horizontalIntersection(C, F, m);
    yield emit(
        Q
            ? `Segment CF meets AB at Q = (${Q[0].toFixed(3)}, ${Q[1].toFixed(3)}).`
            : "Segment CF is parallel to AB, so Q is at infinity.",
        4,
        [
            pointNode("C", C, "active", "C", "chord-end"),
            pointNode("D", D, "idle", "D", "chord-end"),
            pointNode("E", E, "idle", "E", "chord-end"),
            pointNode("F", F, "active", "F", "chord-end"),
            ...(P ? [pointNode("P", P, "highlight", "P", "intersection")] : []),
            ...(Q ? [pointNode("Q", Q, "highlight", "Q", "intersection")] : []),
        ],
        [
            segment("CD", "C", "D", "idle"),
            segment("EF", "E", "F", "idle"),
            segment("DE", "D", "E", "idle"),
            segment("CF", "C", "F", "highlight"),
        ],
        { P: P ?? [Number.NaN, Number.NaN], Q: Q ?? [Number.NaN, Number.NaN] },
    );

    const mp = P ? Math.hypot(P[0] - M[0], P[1] - M[1]) : Number.POSITIVE_INFINITY;
    const mq = Q ? Math.hypot(Q[0] - M[0], Q[1] - M[1]) : Number.POSITIVE_INFINITY;
    const midpointError = P && Q ? Math.hypot((P[0] + Q[0]) / 2 - M[0], (P[1] + Q[1]) / 2 - M[1]) : Number.POSITIVE_INFINITY;

    yield emit(
        `MP = ${mp.toFixed(6)} and MQ = ${mq.toFixed(6)}; midpoint error ${midpointError.toExponential(2)}.`,
        5,
        [
            ...(P ? [pointNode("P", P, "comparing", "P", "intersection")] : []),
            ...(Q ? [pointNode("Q", Q, "comparing", "Q", "intersection")] : []),
        ],
        [],
        { P: P ?? [Number.NaN, Number.NaN], Q: Q ?? [Number.NaN, Number.NaN], MP: mp, MQ: mq, midpointError },
    );

    yield emit(
        `Answer: M is the midpoint of PQ within ${midpointError.toExponential(2)}.`,
        6,
        [
            ...(P ? [pointNode("P", P, "sorted", "P", "intersection")] : []),
            ...(Q ? [pointNode("Q", Q, "sorted", "Q", "intersection")] : []),
        ],
        [],
        { answer: midpointError < 1e-6 },
    );
}

const module: AlgorithmModule = {
    id: "butterfly-theorem-circle",
    name: "Butterfly Theorem",
    category: "geometry",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: { radius: 5, offset: 2, slope1: 1.2, slope2: -0.7 },
    visualType: "point",
    run,
    pseudocode: [
        "draw a circle with chord AB and midpoint M",
        "draw chord CD through M",
        "draw chord EF through M",
        "P <- intersection of DE with AB",
        "Q <- intersection of CF with AB",
        "check MP = MQ",
        "answer: M is the midpoint of PQ",
    ],
    education: {
        intuition:
            "The butterfly theorem is a surprising symmetry statement. Two chords cross at the midpoint of a third chord, and the cross-connections of their endpoints hit the third chord at two points that are themselves symmetric about the same midpoint. The picture looks like a butterfly, with M as the body.",
        invariants: [
            "M lies on AB, CD, and EF.",
            "P and Q lie on the line AB.",
            "The endpoints of each chord lie on the circle.",
        ],
        correctness:
            "Apply a projective transformation that sends the circle to itself and the two chords through M to symmetric lines; cross ratios are preserved. With the symmetric picture the statement MP = MQ is immediate, and projective invariance carries it back to the original configuration. An equivalent proof uses the intersecting-chords theorem and the similarity of the triangles cut by DE and CF.",
        complexityRationale:
            "Each chord needs one quadratic solve and each intersection is a constant amount of arithmetic. Drawing K outline samples costs O(K) time and space, with K fixed at 40 here.",
        uses: [
            "Classical circle geometry and olympiad problems",
            "A clean illustration of projective invariance",
            "Configurations in which midpoints survive complicated constructions",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
            "Eves, A Survey of Geometry, Allyn and Bacon, 1972",
        ],
        workedExample:
            "With radius 5, AB at y = 2, and chords of slopes 1.2 and -0.7 through M = (0,2), the cross-segments meet AB at P and Q with P + Q = 2M, so MP = MQ.",
    },
};

export default module;
