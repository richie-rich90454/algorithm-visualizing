/**
 * simson-line.ts - Simson line of a point on the circumcircle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a triangle ABC and a point P, drop perpendiculars from P to the three
 * side lines AB, BC, CA. Wallace's Simson theorem says the three feet are
 * collinear exactly when P lies on the circumcircle of ABC. The common line is
 * the Simson line of P.
 *
 * The foot of P on the line through X and Y is
 *
 *   F = X + ((P - X) . (Y - X) / |Y - X|^2) (Y - X),
 *
 * and three feet are collinear when the cross product of two consecutive
 * difference vectors vanishes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the triangle and O(K) to sample K circle points
 *   Space: O(K) for the displayed circle samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle vertices are BLUE (unvisited) and P is PINK (highlight).
 *   - Perpendicular feet are YELLOW (comparing) as they are constructed.
 *   - The Simson line and its feet turn GREEN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The feet are collinear for P on the circumcircle and not otherwise.
 *   - Each foot lies on its side line, and PF is perpendicular to that line.
 *   - P at a vertex makes two feet coincide, still a valid degenerate case.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 30;
const CIRCLE_SAMPLES = 48;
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

function norm(a: Pt): number {
    return Math.hypot(a[0], a[1]);
}

function dist(a: Pt, b: Pt): number {
    return norm(sub(a, b));
}

function midpoint(a: Pt, b: Pt): Pt {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function circumcenter(a: Pt, b: Pt, c: Pt): { center: Pt; radius: number } {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < EPS) {
        return { center: midpoint(a, b), radius: dist(a, b) / 2 };
    }
    const aa = dot(a, a);
    const bb = dot(b, b);
    const cc = dot(c, c);
    const center: Pt = [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
    return { center, radius: dist(center, a) };
}

function foot(p: Pt, x: Pt, y: Pt): Pt {
    const dir = sub(y, x);
    const len2 = dot(dir, dir);
    if (len2 < EPS) return x;
    const t = dot(sub(p, x), dir) / len2;
    return add(x, scale(dir, t));
}

function sampleCircle(center: Pt, radius: number, count: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < count; i += 1) {
        const t = (2 * Math.PI * i) / count;
        points.push([center[0] + radius * Math.cos(t), center[1] + radius * Math.sin(t)]);
    }
    return points;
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

function lineEdge(id: string, sourceId: string, targetId: string, state: EntityState, label = ""): VisualEdge {
    return { id, sourceId, targetId, label, state, directed: false };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[]; point?: Pt } | null) ?? {};
    const triangle: Pt[] = task.triangle ?? [
        [0, 0],
        [8, 0],
        [3, 6],
    ];
    const a = triangle[0] ?? [0, 0];
    const b = triangle[1] ?? [4, 0];
    const c = triangle[2] ?? [2, 4];
    const vertices: Pt[] = [a, b, c];
    const labels = ["A", "B", "C"];

    const { center: o, radius } = circumcenter(a, b, c);
    const p = task.point ?? [2.25, 5.75];

    let step = 0;
    const emit = (
        description: string,
        line: number,
        entities: VisualEntity[],
        edges: VisualEdge[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges,
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const circlePts = sampleCircle(o, radius, CIRCLE_SAMPLES);
    const circleEntities = (state: EntityState = "unvisited"): VisualEntity[] =>
        circlePts.map((q, i) => pointNode(`circ-${i}`, q, state, "", "circumcircle"));
    const circleEdges = (state: EntityState = "idle"): VisualEdge[] =>
        circlePts.map((_, i) => lineEdge(`circ-e-${i}`, `circ-${i}`, `circ-${(i + 1) % CIRCLE_SAMPLES}`, state));

    const vertexEntities = (states: EntityState[] = ["unvisited", "unvisited", "unvisited"]): VisualEntity[] =>
        vertices.map((q, i) => pointNode(`v-${i}`, q, states[i] ?? "unvisited", labels[i] ?? String(i), "vertex"));
    const sideEdges = (): VisualEdge[] => [
        lineEdge("side-0", "v-0", "v-1", "active", "AB"),
        lineEdge("side-1", "v-1", "v-2", "active", "BC"),
        lineEdge("side-2", "v-2", "v-0", "active", "CA"),
    ];

    yield emit(
        `Triangle A=(${a[0]}, ${a[1]}), B=(${b[0]}, ${b[1]}), C=(${c[0]}, ${c[1]}) with query point P=(${p[0]}, ${p[1]}).`,
        0,
        [...vertexEntities(), pointNode("p", p, "highlight", "P", "query")],
        sideEdges(),
        { point: [p[0], p[1]] },
    );

    yield emit(
        `Circumcenter O=(${o[0].toFixed(3)}, ${o[1].toFixed(3)}), circumradius R=${radius.toFixed(3)}.`,
        1,
        [...vertexEntities(["active", "active", "active"]), pointNode("o", o, "pivot", "O", "center"), pointNode("p", p, "highlight", "P", "query"), ...circleEntities()],
        [...sideEdges(), ...circleEdges()],
        { center: [o[0], o[1]], radius },
    );

    const onCircle = Math.abs(dist(p, o) - radius) < 1e-9;
    yield emit(
        `|P - O| = ${dist(p, o).toFixed(6)} versus R = ${radius.toFixed(6)}: P is ${onCircle ? "on" : "not on"} the circumcircle.`,
        2,
        [...vertexEntities(["active", "active", "active"]), pointNode("o", o, "pivot", "O", "center"), pointNode("p", p, onCircle ? "sorted" : "error", "P", "query"), ...circleEntities(onCircle ? "visited" : "unvisited")],
        [...sideEdges(), ...circleEdges()],
        { onCircle, distance: dist(p, o), radius },
    );

    const fab = foot(p, a, b);
    const fbc = foot(p, b, c);
    const fca = foot(p, c, a);
    const feet: Array<{ id: string; point: Pt; side: [number, number]; label: string; frameLine: number }> = [
        { id: "f-ab", point: fab, side: [0, 1], label: "Fab", frameLine: 3 },
        { id: "f-bc", point: fbc, side: [1, 2], label: "Fbc", frameLine: 4 },
        { id: "f-ca", point: fca, side: [2, 0], label: "Fca", frameLine: 5 },
    ];

    const feetSoFar: VisualEntity[] = [];
    for (const entry of feet) {
        const from = vertices[entry.side[0]] ?? a;
        const to = vertices[entry.side[1]] ?? b;
        feetSoFar.push(pointNode(entry.id, entry.point, "comparing", entry.label, "foot"));
        yield emit(
            `Perpendicular foot from P to line ${labels[entry.side[0]]}${labels[entry.side[1]]}: ${entry.label}=(${entry.point[0].toFixed(3)}, ${entry.point[1].toFixed(3)}).`,
            entry.frameLine,
            [
                ...vertexEntities(["active", "active", "active"]),
                pointNode("p", p, "highlight", "P", "query"),
                ...feetSoFar,
            ],
            [
                ...sideEdges(),
                lineEdge(`perp-${entry.id}`, "p", entry.id, "highlight"),
                lineEdge(`touch-${entry.id}`, entry.id, `v-${entry.side[0]}`, "idle"),
            ],
            {
                foot: [entry.point[0], entry.point[1]],
                onLine: Math.abs(cross(sub(entry.point, from), sub(to, from))),
            },
        );
    }

    const area2 = cross(sub(fbc, fab), sub(fca, fab));
    const collinear = Math.abs(area2) < 1e-6;
    yield emit(
        `Cross product (Fbc - Fab) x (Fca - Fab) = ${area2.toExponential(3)}: the feet are ${collinear ? "collinear" : "not collinear"}.`,
        6,
        [
            ...vertexEntities(["active", "active", "active"]),
            pointNode("p", p, onCircle ? "sorted" : "error", "P", "query"),
            ...feet.map((entry) => pointNode(entry.id, entry.point, "comparing", entry.label, "foot")),
        ],
        [...sideEdges(), lineEdge("f-ab-fbc", "f-ab", "f-bc", "comparing"), lineEdge("f-bc-fca", "f-bc", "f-ca", "comparing")],
        { cross: area2, collinear },
    );

    const sortedFeet = feet.map((entry) => pointNode(entry.id, entry.point, collinear ? "path" : "error", entry.label, "foot"));
    yield emit(
        collinear
            ? `Draw the common line through Fab, Fbc and Fca: this is the Simson line of P.`
            : `No common line exists because the three feet are not collinear.`,
        7,
        [
            ...vertexEntities(["active", "active", "active"]),
            pointNode("p", p, onCircle ? "sorted" : "error", "P", "query"),
            ...sortedFeet,
        ],
        collinear
            ? [...sideEdges(), lineEdge("simson", "f-ab", "f-ca", "path", "Simson line")]
            : [...sideEdges(), lineEdge("f-ab-fbc", "f-ab", "f-bc", "error"), lineEdge("f-bc-fca", "f-bc", "f-ca", "error")],
        { collinear, onCircle },
    );

    yield emit(
        `Answer: for P ${onCircle ? "on" : "off"} the circumcircle the feet are ${collinear ? "collinear (Simson line)" : "not collinear"}; the theorem predicts collinearity exactly when P is on the circle.`,
        8,
        [
            ...vertexEntities(["sorted", "sorted", "sorted"]),
            pointNode("p", p, onCircle ? "sorted" : "error", "P", "query"),
            ...sortedFeet,
        ],
        collinear
            ? [...sideEdges(), lineEdge("simson", "f-ab", "f-ca", "path", "Simson line")]
            : [...sideEdges()],
        { collinear, onCircle, consistent: collinear === onCircle },
    );
}

const module: AlgorithmModule = {
    id: "simson-line",
    name: "Simson Line",
    category: "geometry",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: { triangle: [[0, 0], [8, 0], [3, 6]], point: [2.25, 5.75] },
    visualType: "point",
    run,
    pseudocode: [
        "read triangle A, B, C and point P",
        "compute circumcenter O and radius R",
        "check |P - O| = R; the theorem needs P on the circumcircle",
        "drop the perpendicular from P to line AB, giving Fab",
        "drop the perpendicular from P to line BC, giving Fbc",
        "drop the perpendicular from P to line CA, giving Fca",
        "test collinearity of the three feet with a cross product",
        "draw the common line through the feet when the test passes",
        "answer: on the circle the feet are collinear, otherwise they are not",
    ],
    education: {
        intuition:
            "Pick a point P and a triangle. Sliding P around changes the three perpendicular feet on the side lines. The surprising fact is that the feet stay on one line exactly while P travels the circumcircle. The line is named after Robert Simson, although Wallace proved the result.",
        invariants: [
            "Each foot lies on its side line and the segment from P to the foot is perpendicular to that line.",
            "The signed area cross product of the three feet vanishes exactly when they are collinear.",
            "On the circumcircle, opposite angles of the cyclic quadrilateral give the needed angle equalities for collinearity.",
        ],
        correctness:
            "Let Fab, Fbc, Fca be the feet. Because the angles at each foot are right angles, P, Fab, C and Fbc are concyclic, and similarly for the other pairs. Chasing inscribed angles shows angle(Fab Fbc, Fbc Fca) equals the angle subtended by arc CA plus the angle subtended by arc AB, which is a straight angle exactly when P lies on the circumcircle. Hence the feet are collinear precisely in that case. The cross product is the coordinate form of the same test.",
        complexityRationale:
            "Circumcenter, projection, and the collinearity test use a constant number of arithmetic operations on three vertices and one point. Displaying K circle samples costs O(K) time and space, with K fixed at 48 here.",
        uses: [
            "Classical triangle geometry proofs",
            "Pedal and antipedal triangle constructions",
            "Teaching cyclic quadrilateral angle chasing",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
            "Johnson, Advanced Euclidean Geometry, Dover, 1960",
        ],
        workedExample:
            "For A=(0,0), B=(8,0), C=(3,6) the circumcenter is (4,1.75) with radius about 4.366. The lattice point P=(2.25,5.75) lies exactly on that circle. The perpendicular feet on AB, BC, CA have a vanishing cross product, so they share the Simson line. Moving P slightly off the circle makes the cross product nonzero and the three feet form a small triangle.",
    },
};

export default module;
