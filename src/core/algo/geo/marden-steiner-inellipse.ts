/**
 * marden-steiner-inellipse.ts - Marden's theorem and the Steiner inellipse
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every triangle has a unique inscribed ellipse tangent to all three sides at
 * their midpoints: the Steiner inellipse. Marden's theorem says its foci are the
 * roots of the derivative of the cubic whose roots are the triangle vertices.
 * Writing the vertices as complex numbers z0, z1, z2 and
 *
 *   p(z) = (z - z0)(z - z1)(z - z2) = z^3 + a z^2 + b z + c,
 *
 * the foci solve p'(z) = 3 z^2 + 2 a z + b = 0, that is
 *
 *   f1, f2 = (-a +/- sqrt(a^2 - 3 b)) / 3.
 *
 * The ellipse is centered at the centroid, its focal distance is half the
 * distance between the foci, and each side midpoint determines the semi-major
 * axis through the constant sum of distances |m - f1| + |m - f2| = 2A.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a triangle plus O(K) to sample K ellipse points
 *   Space: O(K) for the displayed ellipse samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three vertices and three side midpoints are BLUE (unvisited).
 *   - The two foci are YELLOW (comparing) while they are derived.
 *   - The Steiner inellipse outline is GREEN (path) once it is complete.
 *   - Auxiliary segments from a midpoint to each focus are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The derivative roots are the ellipse foci, not its endpoints.
 *   - The inellipse area is pi / (3 sqrt(3)) times the triangle area.
 *   - Tangency happens exactly at the side midpoints.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 30;
const ELLIPSE_SAMPLES = 48;
const EPS = 1e-9;

function cadd(a: Pt, b: Pt): Pt {
    return [a[0] + b[0], a[1] + b[1]];
}

function csub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function cmul(a: Pt, b: Pt): Pt {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function cdiv(a: Pt, b: Pt): Pt {
    const denom = b[0] * b[0] + b[1] * b[1];
    if (denom < EPS) return [0, 0];
    return [(a[0] * b[0] + a[1] * b[1]) / denom, (a[1] * b[0] - a[0] * b[1]) / denom];
}

function cneg(a: Pt): Pt {
    return [-a[0], -a[1]];
}

function cabs(a: Pt): number {
    return Math.hypot(a[0], a[1]);
}

function csqrt(a: Pt): Pt {
    const r = cabs(a);
    if (r < EPS) return [0, 0];
    const re = Math.sqrt(Math.max(0, (r + a[0]) / 2));
    const im = Math.sqrt(Math.max(0, (r - a[0]) / 2)) * (a[1] < 0 ? -1 : 1);
    return [re, im];
}

function midpoint(a: Pt, b: Pt): Pt {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function dot(a: Pt, b: Pt): number {
    return a[0] * b[0] + a[1] * b[1];
}

function triangleArea(a: Pt, b: Pt, c: Pt): number {
    return Math.abs(cross(csub(b, a), csub(c, a))) / 2;
}

function sampleEllipse(center: Pt, semiMajor: number, semiMinor: number, rotation: number, count: number): Pt[] {
    const points: Pt[] = [];
    for (let i = 0; i < count; i += 1) {
        const t = (2 * Math.PI * i) / count;
        const ct = Math.cos(t);
        const st = Math.sin(t);
        const cr = Math.cos(rotation);
        const sr = Math.sin(rotation);
        points.push([
            center[0] + semiMajor * ct * cr - semiMinor * st * sr,
            center[1] + semiMajor * ct * sr + semiMinor * st * cr,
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

function lineEdge(id: string, sourceId: string, targetId: string, state: EntityState, label = ""): VisualEdge {
    return { id, sourceId, targetId, label, state, directed: false };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[] } | null) ?? {};
    const triangle: Pt[] = task.triangle ?? [
        [0, 0],
        [8, 0],
        [2, 6],
    ];
    const z0 = triangle[0] ?? [0, 0];
    const z1 = triangle[1] ?? [4, 0];
    const z2 = triangle[2] ?? [2, 4];
    const labels = ["A", "B", "C"];
    const vertices: Pt[] = [z0, z1, z2];

    let step = 0;
    const frame = (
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

    const area = triangleArea(z0, z1, z2);
    const baseEntities = (): VisualEntity[] =>
        vertices.map((p, i) => pointNode(`v-${i}`, p, "unvisited", labels[i] ?? String(i), "vertex"));
    const baseEdges = (): VisualEdge[] => [
        lineEdge("side-0", "v-0", "v-1", "active", "c"),
        lineEdge("side-1", "v-1", "v-2", "active", "a"),
        lineEdge("side-2", "v-2", "v-0", "active", "b"),
    ];

    yield frame(
        `Triangle with vertices ${labels[0]}=(${z0[0]}, ${z0[1]}), ${labels[1]}=(${z1[0]}, ${z1[1]}), ${labels[2]}=(${z2[0]}, ${z2[1]}).`,
        0,
        baseEntities(),
        baseEdges(),
        { area },
    );

    if (area < 1e-7) {
        yield frame("Degenerate triangle: the inellipse collapses, so there is nothing to construct.", 0, baseEntities(), baseEdges(), { area, degenerate: true });
        return;
    }

    const a = cneg(cadd(cadd(z0, z1), z2));
    const b = cadd(cadd(cmul(z0, z1), cmul(z1, z2)), cmul(z2, z0));
    const c = cneg(cmul(cmul(z0, z1), z2));

    yield frame(
        `Cubic coefficients: a = (${a[0].toFixed(3)}, ${a[1].toFixed(3)}), b = (${b[0].toFixed(3)}, ${b[1].toFixed(3)}), c = (${c[0].toFixed(3)}, ${c[1].toFixed(3)}).`,
        1,
        baseEntities(),
        baseEdges(),
        { a: [a[0], a[1]], b: [b[0], b[1]], c: [c[0], c[1]] },
    );

    yield frame(
        `Differentiate term by term: p'(z) = 3z^2 + 2az + b.`,
        2,
        baseEntities(),
        baseEdges(),
        { coefficientA: [a[0], a[1]], coefficientB: [b[0], b[1]] },
    );

    const disc = csub(cmul(a, a), cmul([3, 0], b));
    yield frame(
        `The quadratic formula needs a^2 - 3b = (${disc[0].toFixed(3)}, ${disc[1].toFixed(3)}).`,
        3,
        baseEntities(),
        baseEdges(),
        { discriminant: [disc[0], disc[1]] },
    );

    const root = csqrt(disc);
    const third: Pt = [3, 0];
    const f1 = cdiv(cadd(cneg(a), root), third);
    const f2 = cdiv(csub(cneg(a), root), third);
    const fociEntities = [
        ...baseEntities(),
        pointNode("f-0", f1, "comparing", "f1", "focus"),
        pointNode("f-1", f2, "comparing", "f2", "focus"),
    ];
    yield frame(
        `Quadratic roots are the foci: f1 = (${f1[0].toFixed(3)}, ${f1[1].toFixed(3)}), f2 = (${f2[0].toFixed(3)}, ${f2[1].toFixed(3)}).`,
        4,
        fociEntities,
        baseEdges(),
        { f1: [f1[0], f1[1]], f2: [f2[0], f2[1]] },
    );

    const center = midpoint(f1, f2);
    const centroid: Pt = [(z0[0] + z1[0] + z2[0]) / 3, (z0[1] + z1[1] + z2[1]) / 3];
    yield frame(
        `Center = midpoint of the foci = (${center[0].toFixed(3)}, ${center[1].toFixed(3)}), equal to the centroid (${centroid[0].toFixed(3)}, ${centroid[1].toFixed(3)}).`,
        5,
        [...fociEntities, pointNode("center", center, "pivot", "G", "center")],
        baseEdges(),
        { center: [center[0], center[1]], centroid: [centroid[0], centroid[1]] },
    );

    const mids: Pt[] = [midpoint(z1, z2), midpoint(z2, z0), midpoint(z0, z1)];
    const midIds = ["m-0", "m-1", "m-2"];
    const midEntities = [
        ...fociEntities,
        pointNode("center", center, "pivot", "G", "center"),
        ...mids.map((m, i) => pointNode(midIds[i] ?? `m-${i}`, m, "active", `m${i}`, "midpoint")),
    ];
    const focusEdges: VisualEdge[] = mids.flatMap((_, i) => [
        lineEdge(`fm-${i}-0`, midIds[i] ?? `m-${i}`, "f-0", "highlight"),
        lineEdge(`fm-${i}-1`, midIds[i] ?? `m-${i}`, "f-1", "highlight"),
    ]);

    const distances = mids.map((m) => (cabs(csub(m, f1)) + cabs(csub(m, f2))) / 2);
    const semiMajor = distances.reduce((sum, value) => sum + value, 0) / distances.length;
    yield frame(
        `Each midpoint gives 2A = |m - f1| + |m - f2|; averaging gives semi-major A = ${semiMajor.toFixed(3)} (spread ${(Math.max(...distances) - Math.min(...distances)).toExponential(2)}).`,
        6,
        midEntities,
        [...baseEdges(), ...focusEdges],
        { semiMajor, distances: distances.map((d) => Number(d.toFixed(6))) },
    );

    const focal = cabs(csub(f1, f2)) / 2;
    const semiMinor = Math.sqrt(Math.max(0, semiMajor * semiMajor - focal * focal));
    yield frame(
        `Focal distance C = |f1 - f2| / 2 = ${focal.toFixed(3)}, so semi-minor B = sqrt(A^2 - C^2) = ${semiMinor.toFixed(3)}.`,
        7,
        midEntities,
        [...baseEdges(), ...focusEdges],
        { focal, semiMinor },
    );

    const rotation = Math.atan2(f1[1] - f2[1], f1[0] - f2[0]);
    const outline = sampleEllipse(center, semiMajor, semiMinor, rotation, ELLIPSE_SAMPLES);
    const ellipseEntities = outline.map((p, i) => pointNode(`e-${i}`, p, "path", "", "ellipse"));
    const ellipseEdges = outline.map((_, i) =>
        lineEdge(`ee-${i}`, `e-${i}`, `e-${(i + 1) % ELLIPSE_SAMPLES}`, "path"),
    );
    yield frame(
        `Sampling the ellipse at G with semi-axes A = ${semiMajor.toFixed(3)}, B = ${semiMinor.toFixed(3)} and rotation ${(rotation * 180 / Math.PI).toFixed(1)} degrees.`,
        8,
        [...midEntities, ...ellipseEntities],
        [...baseEdges(), ...ellipseEdges],
        { semiMajor, semiMinor, rotation },
    );

    const tangency: number[] = mids.map((m) => Math.abs(cabs(csub(m, f1)) + cabs(csub(m, f2)) - 2 * semiMajor));
    yield frame(
        `Tangency check at every midpoint: max |m - f1| + |m - f2| - 2A| = ${Math.max(...tangency).toExponential(2)}.`,
        9,
        [...midEntities, ...ellipseEntities],
        [...baseEdges(), ...ellipseEdges],
        { maxResidual: Math.max(...tangency) },
    );

    const ellipseArea = Math.PI * semiMajor * semiMinor;
    const ratio = ellipseArea / area;
    const expected = Math.PI / (3 * Math.sqrt(3));
    yield frame(
        `Steiner inellipse area ${ellipseArea.toFixed(3)} is ${ratio.toFixed(4)} of the triangle area (expected pi / (3 sqrt 3) = ${expected.toFixed(4)}).`,
        10,
        [
            ...vertices.map((p, i) => pointNode(`v-${i}`, p, "sorted", labels[i] ?? String(i), "vertex")),
            ...mids.map((m, i) => pointNode(midIds[i] ?? `m-${i}`, m, "sorted", `m${i}`, "midpoint")),
            ...ellipseEntities,
        ],
        [...baseEdges(), ...ellipseEdges],
        { ellipseArea, ratio, expected },
    );
}

const module: AlgorithmModule = {
    id: "marden-steiner-inellipse",
    name: "Marden's Theorem (Steiner Inellipse)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(K)" },
    defaultInput: { triangle: [[0, 0], [8, 0], [2, 6]] },
    visualType: "point",
    run,
    pseudocode: [
        "read the triangle vertices as complex numbers z0, z1, z2",
        "form the cubic p(z) = (z - z0)(z - z1)(z - z2)",
        "differentiate: p'(z) = 3z^2 + 2az + b",
        "compute the discriminant a^2 - 3b of the derivative",
        "foci f1, f2 = (-a +/- sqrt(a^2 - 3b)) / 3",
        "center <- (f1 + f2) / 2, which equals the centroid",
        "for each side midpoint m: A <- (|m - f1| + |m - f2|) / 2",
        "C <- |f1 - f2| / 2; semi-minor B <- sqrt(A^2 - C^2)",
        "sample the ellipse at the center with axes A, B and rotation of f1f2",
        "check that every side midpoint lies on the ellipse (tangency)",
        "answer: the Steiner inellipse with the two derivative roots as foci",
    ],
    education: {
        intuition:
            "The Steiner inellipse is the unique ellipse inside a triangle that touches all three sides at their midpoints. Marden's theorem turns this geometric object into algebra: treat the vertices as complex numbers, form the cubic with those roots, and the ellipse foci are exactly the roots of the derivative. The centroid becomes the ellipse center, and each midpoint fixes the size through the constant sum of distances to the foci.",
        invariants: [
            "The two foci are the roots of p'(z), so their sum is twice the centroid.",
            "For every point m on the ellipse, |m - f1| + |m - f2| equals 2A.",
            "Each side midpoint is a tangency point, not merely a point on the ellipse.",
        ],
        correctness:
            "Marden's theorem states that the zeros of the derivative of a cubic lie at the foci of the Steiner inellipse of the triangle formed by the cubic's roots. Given the foci, an ellipse is determined by any one point on it: the constant 2A is the sum of distances to the foci. A side midpoint lies on the inellipse by definition of tangency, so averaging the three midpoint values recovers A. The focal distance C is half the separation of the foci, and B follows from A^2 = B^2 + C^2. Sampling the resulting ellipse therefore reproduces the unique inscribed ellipse.",
        complexityRationale:
            "Complex arithmetic on three vertices and two roots is constant work. Building the displayed outline costs O(K) time and space for K samples, with K fixed at 48 here.",
        uses: [
            "Deriving triangle ellipse properties without solving a tangent system",
            "Illustrating the connection between polynomial roots and geometry",
            "Starting point for higher-degree Marden-type theorems",
        ],
        references: [
            "Marden, Geometry of Polynomials, American Mathematical Society, 1966",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
        ],
        workedExample:
            "For A = (0,0), B = (8,0), C = (2,6), the cubic has a = -10 - 6i, b = 16 + 48i, and c = 0. Its derivative discriminant a^2 - 3b = 16 - 24i, whose square root is about 4.735 - 2.534i. The foci are therefore near (4.91, 1.16) and (1.76, 2.85). The center is the centroid (10/3, 2), the midpoint distances give A = 2.548, and B = 1.813. The ellipse touches each side at its midpoint and its area is pi / (3 sqrt 3) times the triangle area.",
    },
};

export default module;
