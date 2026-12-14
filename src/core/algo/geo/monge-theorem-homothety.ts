/**
 * monge-theorem-homothety.ts - Monge's theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For two circles the external tangents meet at the external homothety center,
 * which divides the segment between the centers externally in the ratio of the
 * radii:
 *
 *   E_ij = (r_i C_j - r_j C_i) / (r_i - r_j)
 *   I_ij = (r_i C_j + r_j C_i) / (r_i + r_j)
 *
 * Monge's theorem says that for three circles the three external centers
 * E_01, E_12, E_20 are collinear. Each choice of one external and two internal
 * centers is collinear as well; those four lines are the axes of similitude.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the centers, plus O(K) for the circle outlines
 *   Space: O(K) for the displayed outlines
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three circles are drawn in BLUE.
 *   - The homothety center being computed is YELLOW (comparing).
 *   - The Monge line and its endpoints are GREEN (path / sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal radii put the external center at infinity; the module reports it.
 *   - The external center lies outside the segment between the two centers.
 *   - The internal center lies between the two centers.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 22;
const CIRCLE_SAMPLES = 36;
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

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function norm(a: Pt): number {
    return Math.hypot(a[0], a[1]);
}

interface Circle {
    center: Pt;
    radius: number;
}

function externalCenter(c1: Circle, c2: Circle): Pt | null {
    const dr = c1.radius - c2.radius;
    if (Math.abs(dr) < EPS) return null;
    return scale(sub(scale(c2.center, c1.radius), scale(c1.center, c2.radius)), 1 / dr);
}

function internalCenter(c1: Circle, c2: Circle): Pt {
    const sum = c1.radius + c2.radius;
    return scale(add(scale(c2.center, c1.radius), scale(c1.center, c2.radius)), 1 / Math.max(EPS, sum));
}

function circleOutline(circle: Circle): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < CIRCLE_SAMPLES; i += 1) {
        const angle = (2 * Math.PI * i) / CIRCLE_SAMPLES;
        points.push([
            circle.center[0] + circle.radius * Math.cos(angle),
            circle.center[1] + circle.radius * Math.sin(angle),
        ]);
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

function segment(id: string, sourceId: string, targetId: string, state: EntityState): VisualEdge {
    return { id, sourceId, targetId, label: "", state, directed: false };
}

function collinearity(p: Pt, q: Pt, r: Pt): number {
    return Math.abs(cross(sub(q, p), sub(r, p)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { circles?: Array<{ x: number; y: number; r: number }> } | null) ?? {};
    const raw = task.circles && task.circles.length === 3
        ? task.circles
        : [
              { x: 0, y: 0, r: 1 },
              { x: 7, y: 0, r: 2 },
              { x: 3, y: 6, r: 3 },
          ];
    const circles: Circle[] = raw.map((c) => ({ center: [c.x, c.y], radius: Math.max(EPS, c.r) }));

    const c0 = circles[0]!;
    const c1 = circles[1]!;
    const c2 = circles[2]!;
    const e01 = externalCenter(c0, c1);
    const e12 = externalCenter(c1, c2);
    const e20 = externalCenter(c2, c0);
    const i01 = internalCenter(c0, c1);
    const i12 = internalCenter(c1, c2);
    const i20 = internalCenter(c2, c0);

    const externalDeterminant = e01 && e12 && e20 ? collinearity(e01, e12, e20) : Number.POSITIVE_INFINITY;
    const mixedDeterminant = e01 ? collinearity(e01, i12, i20) : Number.POSITIVE_INFINITY;

    let step = 0;
    const emit = (
        description: string,
        line: number,
        extra: VisualEntity[],
        extraEdges: VisualEdge[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        circles.forEach((circle, index) => {
            const outline = circleOutline(circle);
            outline.forEach((p, s) => {
                entities.push(pointNode(`circle-${index}-p-${s}`, p, "path", "", "circle"));
            });
            for (let s = 0; s < CIRCLE_SAMPLES; s += 1) {
                edges.push(
                    segment(
                        `circle-${index}-e-${s}`,
                        `circle-${index}-p-${s}`,
                        `circle-${index}-p-${(s + 1) % CIRCLE_SAMPLES}`,
                        "path",
                    ),
                );
            }
            entities.push(pointNode(`center-${index}`, circle.center, "active", `C${index}`, "center"));
        });
        return {
            stepNumber: step++,
            entities: [...entities, ...extra],
            edges: [...edges, ...extraEdges],
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    yield emit("Three circles with radii r0, r1, r2.", 0, [], [], {
        radii: circles.map((circle) => circle.radius),
    });

    yield emit(
        e01 ? `External center E01 = (${e01[0].toFixed(3)}, ${e01[1].toFixed(3)}).` : "Circles 0 and 1 have equal radii, so E01 is at infinity.",
        1,
        e01 ? [pointNode("E01", e01, "comparing", "E01", "external")] : [],
        [],
        { e01: e01 ?? [Number.NaN, Number.NaN] },
    );

    yield emit(
        e12 ? `External center E12 = (${e12[0].toFixed(3)}, ${e12[1].toFixed(3)}).` : "Circles 1 and 2 have equal radii, so E12 is at infinity.",
        2,
        [e01, e12].flatMap((p, index) => (p ? [pointNode(index === 0 ? "E01" : "E12", p, "comparing", index === 0 ? "E01" : "E12", "external")] : [])),
        [],
        { e12: e12 ?? [Number.NaN, Number.NaN] },
    );

    yield emit(
        e20 ? `External center E20 = (${e20[0].toFixed(3)}, ${e20[1].toFixed(3)}).` : "Circles 2 and 0 have equal radii, so E20 is at infinity.",
        3,
        [e01, e12, e20].flatMap((p, index) =>
            p ? [pointNode(["E01", "E12", "E20"][index]!, p, "comparing", ["E01", "E12", "E20"][index]!, "external")] : [],
        ),
        [],
        { e20: e20 ?? [Number.NaN, Number.NaN] },
    );

    const externalOk = Number.isFinite(externalDeterminant) && externalDeterminant < 1e-6;
    yield emit(
        `Cross product of E01->E12 and E01->E20 is ${externalDeterminant.toExponential(2)}; collinear: ${externalOk}.`,
        4,
        [e01, e12, e20].flatMap((p, index) =>
            p ? [pointNode(["E01", "E12", "E20"][index]!, p, "comparing", ["E01", "E12", "E20"][index]!, "external")] : [],
        ),
        [],
        { externalDeterminant, externalOk },
    );

    const lineExtras = (p: Pt, q: Pt, prefix: string): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const direction = sub(q, p);
        const length = Math.max(EPS, norm(direction));
        const unit = scale(direction, 1 / length);
        const start = add(p, scale(unit, -2));
        const end = add(q, scale(unit, 2));
        return {
            entities: [
                pointNode(`${prefix}-0`, start, "sorted", "", "line-end"),
                pointNode(`${prefix}-1`, end, "sorted", "", "line-end"),
            ],
            edges: [segment(`${prefix}-e`, `${prefix}-0`, `${prefix}-1`, "sorted")],
        };
    };

    const externalLine = e01 && e12 ? lineExtras(e01, e12, "monge-ext") : { entities: [], edges: [] };
    yield emit(
        externalOk
            ? "Draw the Monge line through E01, E12, and E20."
            : "No finite external Monge line for equal radii.",
        5,
        [
            ...(e01 ? [pointNode("E01", e01, "sorted", "E01", "external")] : []),
            ...(e12 ? [pointNode("E12", e12, "sorted", "E12", "external")] : []),
            ...(e20 ? [pointNode("E20", e20, "sorted", "E20", "external")] : []),
            ...externalLine.entities,
        ],
        externalLine.edges,
        { externalOk },
    );

    const mixedOk = Number.isFinite(mixedDeterminant) && mixedDeterminant < 1e-6;
    yield emit(
        `Internal centers I01, I12, I20 give the mixed axis E01-I12-I20 with cross product ${mixedDeterminant.toExponential(2)}; collinear: ${mixedOk}.`,
        6,
        [
            pointNode("I01", i01, "highlight", "I01", "internal"),
            pointNode("I12", i12, "highlight", "I12", "internal"),
            pointNode("I20", i20, "highlight", "I20", "internal"),
            ...(e01 ? [pointNode("E01", e01, "sorted", "E01", "external")] : []),
            ...lineExtras(e01 ?? i01, i12, "monge-mix").entities,
        ],
        lineExtras(e01 ?? i01, i12, "monge-mix").edges,
        { mixedDeterminant, mixedOk },
    );

    yield emit(
        `Answer: every axis of similitude is a straight line; the external axis is ${externalOk ? "confirmed" : "not finite"}.`,
        7,
        [
            ...(e01 ? [pointNode("E01", e01, "sorted", "E01", "external")] : []),
            ...(e12 ? [pointNode("E12", e12, "sorted", "E12", "external")] : []),
            ...(e20 ? [pointNode("E20", e20, "sorted", "E20", "external")] : []),
        ],
        [],
        { answer: externalOk && mixedOk },
    );
}

const module: AlgorithmModule = {
    id: "monge-theorem-homothety",
    name: "Monge's Theorem",
    category: "geometry",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: {
        circles: [
            { x: 0, y: 0, r: 1 },
            { x: 7, y: 0, r: 2 },
            { x: 3, y: 6, r: 3 },
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with three circles of radii r0, r1, r2",
        "external center E01 of circles 0 and 1",
        "external center E12 of circles 1 and 2",
        "external center E20 of circles 2 and 0",
        "check that E01, E12, E20 are collinear",
        "draw the Monge line through them",
        "internal centers I01, I12, I20 and the mixed axes",
        "answer: each axis of similitude is a straight line",
    ],
    education: {
        intuition:
            "A homothety centered at a point maps one circle onto another when the point sits on the line of centers at a distance proportional to the radii. For two circles there are two such centers: the external one where the tangents cross outside, and the internal one between the circles. Monge's theorem says that when three circles are present, the three external centers line up, and the same happens for each mix of one external and two internal centers.",
        invariants: [
            "The external center divides C_i C_j externally in the ratio r_i : r_j.",
            "The internal center divides C_i C_j internally in the ratio r_i : r_j.",
            "A homothety at either center maps one circle exactly onto the other.",
        ],
        correctness:
            "View the three circles as shadows of one another under homotheties. Composing the homothety from circle 0 to circle 1 with the homothety from circle 1 to circle 2 gives a homothety from circle 0 to circle 2. Its center must lie on the line through the two factor centers, which is exactly the collinearity statement. Choosing external or internal centers changes only the signs of the ratios, giving the four axes of similitude.",
        complexityRationale:
            "Each homothety center is a fixed number of vector operations. Drawing K samples per circle outline costs O(K) time and space, with K fixed at 36 here.",
        uses: [
            "Classical projective geometry and tangent constructions",
            "Reasoning about circles in computer-aided design",
            "A clean example of composing geometric transformations",
        ],
        references: [
            "Monge, Geometrie descriptive, 1799",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
        ],
        workedExample:
            "For circles centered at (0,0), (7,0), and (3,6) with radii 1, 2, and 3, the external centers are (-7,0), (15,-12), and (-1.5,-3). The cross product of the first two direction vectors is zero, so the three points are collinear.",
    },
};

export default module;
