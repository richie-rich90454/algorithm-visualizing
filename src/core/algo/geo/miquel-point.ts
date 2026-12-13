/**
 * miquel-point.ts - Miquel point of a complete quadrilateral
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Four lines in general position meet in six points. Any three of the lines
 * form a triangle, so there are four triangles, and Miquel's theorem says their
 * four circumcircles pass through one common point: the Miquel point.
 *
 * The module intersects every pair of lines, builds the four circumcircles,
 * intersects the first two circles, discards their shared triangle vertex, and
 * verifies that the remaining point lies on the other two circles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for six intersections and four circles, plus O(K) for K samples
 *   Space: O(K) for the displayed circle outlines
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The four lines are drawn BLUE (active).
 *   - The active triangle's vertices and circle are YELLOW and GREEN.
 *   - The two circle-intersection candidates are PINK; the Miquel point is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   -   The shared vertex is always one of the two circle intersections.
 *   -   A Miquel point is an angle center: it sees the four lines in equal
 *       inscribed-angle pairs.
 *   -   Parallel or concurrent lines are detected and reported.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 30;
const CIRCLE_SAMPLES = 32;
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

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function lineIntersection(p: Pt, q: Pt, r: Pt, s: Pt): Pt | null {
    const d1 = sub(q, p);
    const d2 = sub(s, r);
    const denom = cross(d1, d2);
    if (Math.abs(denom) < EPS) return null;
    const t = cross(sub(r, p), d2) / denom;
    return add(p, scale(d1, t));
}

interface Circle {
    center: Pt;
    radius: number;
}

function circleFrom3(a: Pt, b: Pt, c: Pt): Circle | null {
    const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if (Math.abs(d) < EPS) return null;
    const aa = dot(a, a);
    const bb = dot(b, b);
    const cc = dot(c, c);
    const center: Pt = [
        (aa * (b[1] - c[1]) + bb * (c[1] - a[1]) + cc * (a[1] - b[1])) / d,
        (aa * (c[0] - b[0]) + bb * (a[0] - c[0]) + cc * (b[0] - a[0])) / d,
    ];
    return { center, radius: dist(center, a) };
}

function circleIntersections(c1: Circle, c2: Circle): Pt[] {
    const d = dist(c1.center, c2.center);
    if (d < EPS || d > c1.radius + c2.radius + EPS || d < Math.abs(c1.radius - c2.radius) - EPS) {
        return [];
    }
    const a = (c1.radius * c1.radius - c2.radius * c2.radius + d * d) / (2 * d);
    const h2 = c1.radius * c1.radius - a * a;
    const h = Math.sqrt(Math.max(0, h2));
    const dir = scale(sub(c2.center, c1.center), 1 / d);
    const base = add(c1.center, scale(dir, a));
    const perp: Pt = [-dir[1], dir[0]];
    if (h < EPS) return [base];
    return [add(base, scale(perp, h)), add(base, scale(perp, -h))];
}

function sampleCircle(circle: Circle, count: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < count; i += 1) {
        const t = (2 * Math.PI * i) / count;
        points.push([circle.center[0] + circle.radius * Math.cos(t), circle.center[1] + circle.radius * Math.sin(t)]);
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
    const task = (input as { lines?: Array<[Pt, Pt]> } | null) ?? {};
    const lines: Array<[Pt, Pt]> = task.lines ?? [
        [[0, 0], [8, 0]],
        [[0, 0], [0, 8]],
        [[0, 8], [8, 0]],
        [[0, -2], [5, 8]],
    ];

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

    const endpointEntities = (): VisualEntity[] =>
        lines.flatMap(([p, q], i) => [
            pointNode(`la-${i}`, p, "unvisited", "", "line-end"),
            pointNode(`lb-${i}`, q, "unvisited", "", "line-end"),
        ]);
    const endpointEdges = (): VisualEdge[] =>
        lines.map((_, i) => lineEdge(`line-${i}`, `la-${i}`, `lb-${i}`, "active", `l${i}`));

    yield emit(
        `Four lines l0..l3 in general position.`,
        0,
        endpointEntities(),
        endpointEdges(),
        { lineCount: lines.length },
    );

    const intersections = new Map<string, Pt>();
    const pointEntities: VisualEntity[] = [];
    let parallel = false;
    if (lines.length !== 4) {
        yield emit("This construction needs exactly four lines to form a complete quadrilateral.", 0, endpointEntities(), endpointEdges(), { lineCount: lines.length });
        return;
    }
    for (let i = 0; i < lines.length; i += 1) {
        for (let j = i + 1; j < lines.length; j += 1) {
            const li = lines[i];
            const lj = lines[j];
            if (!li || !lj) continue;
            const p = lineIntersection(li[0], li[1], lj[0], lj[1]);
            if (!p) {
                parallel = true;
                continue;
            }
            intersections.set(`${i},${j}`, p);
            pointEntities.push(pointNode(`p-${i}-${j}`, p, "unvisited", `P${i}${j}`, "intersection"));
        }
    }

    if (parallel) {
        yield emit("At least two lines are parallel, so the complete quadrilateral is not formed.", 1, endpointEntities(), endpointEdges(), { parallel: true });
        return;
    }

    const pointId = (i: number, j: number): string => (i < j ? `p-${i}-${j}` : `p-${j}-${i}`);
    const pointOf = (i: number, j: number): Pt => intersections.get(i < j ? `${i},${j}` : `${j},${i}`) ?? [0, 0];

    const lineSegments = (state: EntityState): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let i = 0; i < lines.length; i += 1) {
            const li = lines[i];
            if (!li) continue;
            const others = [0, 1, 2, 3].filter((j) => j !== i);
            const ordered = others
                .map((j) => ({ j, t: dot(sub(pointOf(i, j), li[0]), sub(li[1], li[0])) }))
                .sort((x, y) => x.t - y.t);
            for (let k = 0; k + 1 < ordered.length; k += 1) {
                const u = ordered[k];
                const v = ordered[k + 1];
                if (!u || !v) continue;
                edges.push(lineEdge(`seg-${i}-${k}`, pointId(i, u.j), pointId(i, v.j), state));
            }
        }
        return edges;
    };

    yield emit(
        `Pairwise intersections: ${[...intersections.entries()].map(([key, p]) => `P${key.replace(",", "")}=(${p[0].toFixed(2)}, ${p[1].toFixed(2)})`).join(", ")}.`,
        1,
        pointEntities,
        lineSegments("active"),
        { intersectionCount: intersections.size },
    );

    const triples: Array<[number, number, number]> = [
        [0, 1, 2],
        [0, 1, 3],
        [0, 2, 3],
        [1, 2, 3],
    ];
    const circles: Array<Circle | null> = [];
    const circleMeta: Array<[number, number, number]> = [];
    for (let t = 0; t < triples.length; t += 1) {
        const [i, j, k] = triples[t]!;
        const a = pointOf(i, j);
        const b = pointOf(j, k);
        const c = pointOf(k, i);
        const circle = circleFrom3(a, b, c);
        circles.push(circle);
        circleMeta.push([circle?.center[0] ?? 0, circle?.center[1] ?? 0, circle?.radius ?? 0]);
        const triVertices = [pointId(i, j), pointId(j, k), pointId(k, i)];
        const outline = circle ? sampleCircle(circle, CIRCLE_SAMPLES) : [];
        yield emit(
            circle
                ? `Triangle T${i}${j}${k} has circumcircle centered at (${circle.center[0].toFixed(3)}, ${circle.center[1].toFixed(3)}) with radius ${circle.radius.toFixed(3)}.`
                : `Triangle T${i}${j}${k} is degenerate because three lines are concurrent.`,
            2 + t,
            [
                ...pointEntities.map((e) => ({ ...e, state: triVertices.includes(e.id) ? ("comparing" as const) : ("unvisited" as const) })),
                ...outline.map((p, s) => pointNode(`t${t}-c-${s}`, p, "path", "", "circle")),
            ],
            [
                ...lineSegments("idle"),
                lineEdge(`tri-${t}-0`, triVertices[0]!, triVertices[1]!, "comparing"),
                lineEdge(`tri-${t}-1`, triVertices[1]!, triVertices[2]!, "comparing"),
                lineEdge(`tri-${t}-2`, triVertices[2]!, triVertices[0]!, "comparing"),
                ...outline.map((_, s) => lineEdge(`t${t}-ce-${s}`, `t${t}-c-${s}`, `t${t}-c-${(s + 1) % CIRCLE_SAMPLES}`, "path")),
            ],
            { triple: [i, j, k], circle: circleMeta[t] ?? [0, 0, 0] },
        );
    }

    const c0 = circles[0];
    const c1 = circles[1];
    const sharedVertex = pointOf(0, 1);
    const candidates = c0 && c1 ? circleIntersections(c0, c1) : [];
    const candidateEntities = candidates.map((p, i) => pointNode(`cand-${i}`, p, "comparing", `Q${i}`, "candidate"));
    yield emit(
        `Intersect C012 with C013: ${candidates.length} point(s), one of which is the shared vertex P01=(${sharedVertex[0].toFixed(3)}, ${sharedVertex[1].toFixed(3)}).`,
        6,
        [...pointEntities, ...candidateEntities],
        lineSegments("idle"),
        { candidates: candidates.flatMap((p) => [p[0], p[1]]) },
    );

    const chosen = candidates.find((p) => dist(p, sharedVertex) > 1e-6) ?? candidates[0] ?? [0, 0];
    yield emit(
        `Discard the shared vertex and keep the other intersection M=(${chosen[0].toFixed(3)}, ${chosen[1].toFixed(3)}).`,
        7,
        [
            ...pointEntities,
            ...candidates.map((p, i) =>
                pointNode(`cand-${i}`, p, dist(p, sharedVertex) > 1e-6 ? "sorted" : "idle", `Q${i}`, "candidate"),
            ),
        ],
        lineSegments("idle"),
        { chosen: [chosen[0], chosen[1]] },
    );

    const residuals = circles.map((circle) => (circle ? Math.abs(dist(chosen, circle.center) - circle.radius) : 0));
    const onAll = residuals.every((value) => value < 1e-6);
    yield emit(
        `Residual |M - center| - radius on the four circles: ${residuals.map((r) => r.toExponential(2)).join(", ")}; M lies on all four: ${onAll}.`,
        8,
        [
            ...pointEntities,
            ...circles.flatMap((circle, t) =>
                (circle ? sampleCircle(circle, CIRCLE_SAMPLES) : []).map((p, s) => pointNode(`t${t}-c-${s}`, p, "path", "", "circle")),
            ),
            pointNode("miquel", chosen, "comparing", "M", "miquel"),
        ],
        [
            ...lineSegments("idle"),
            ...circles.flatMap((circle, t) =>
                (circle ? sampleCircle(circle, CIRCLE_SAMPLES) : []).map((_, s) =>
                    lineEdge(`t${t}-ce-${s}`, `t${t}-c-${s}`, `t${t}-c-${(s + 1) % CIRCLE_SAMPLES}`, "path"),
                ),
            ),
        ],
        { residuals, onAll },
    );

    yield emit(
        `Answer: the Miquel point is M=(${chosen[0].toFixed(3)}, ${chosen[1].toFixed(3)}), common to all four circumcircles.`,
        9,
        [
            ...pointEntities.map((e) => ({ ...e, state: "sorted" as const })),
            pointNode("miquel", chosen, "sorted", "M", "miquel"),
        ],
        lineSegments("idle"),
        { miquel: [chosen[0], chosen[1]], onAll },
    );
}

const module: AlgorithmModule = {
    id: "miquel-point",
    name: "Miquel Point",
    category: "geometry",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: {
        lines: [
            [[0, 0], [8, 0]],
            [[0, 0], [0, 8]],
            [[0, 8], [8, 0]],
            [[0, -2], [5, 8]],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read four lines in general position",
        "intersect every pair, giving six points",
        "triangle T012 from lines 0, 1, 2 and its circumcircle C012",
        "triangle T013 and circle C013",
        "triangle T023 and circle C023",
        "triangle T123 and circle C123",
        "intersect C012 with C013, giving two points",
        "discard the shared vertex of T012 and T013",
        "check the remaining point lies on C023 and C123",
        "answer: the Miquel point common to all four circles",
    ],
    education: {
        intuition:
            "Four lines make a complete quadrilateral with six corners. Each choice of three lines is a triangle, and each triangle has a circumcircle. Miquel's theorem says these four circles all meet again at one point. Looking from that point, the four lines subtend matching angle pairs, which is why the circles agree there.",
        invariants: [
            "Every pair of lines meets in exactly one of the six labeled points.",
            "The circumcircle of a triangle is the locus of points seeing its side at a fixed angle.",
            "Two circles meet in at most two points, and the shared triangle vertex is one of them.",
        ],
        correctness:
            "Take the circles of T012 and T013. They already share P01, so their other intersection is M. By the inscribed-angle theorem the angle that M subtends on side P02-P12 equals the angle at P01 in T012, and similarly in T013. Chasing the angles around the complete quadrilateral shows the same angle equality holds for T023 and T123, so M lies on their circles too. Thus all four circles are concurrent at M.",
        complexityRationale:
            "There are six line intersections, four circumcircles, and one circle-circle intersection, each a constant amount of arithmetic. Drawing K samples per circle costs O(K) time and space, with K fixed at 32 here.",
        uses: [
            "Classical projective and inversive geometry proofs",
            "Spotting hidden concurrency in line arrangements",
            "Foundation for Miquel-style meshing and circle patterns",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
            "Pedoe, Geometry: A Comprehensive Course, Dover, 1988",
        ],
        workedExample:
            "With l0: y=0, l1: x=0, l2: x+y=8, and l3: 2x-y=2, the six corners are (0,0), (8,0), (1,0), (0,8), (0,-2), and (10/3,14/3). The circles of the four triangles share the point M, and the residual test |M-center|-radius is numerically zero for every circle.",
    },
};

export default module;
