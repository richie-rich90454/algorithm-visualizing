/**
 * napoleon-theorem.ts - Napoleon's equilateral-centroid theorem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Erect an equilateral triangle on each side of a triangle ABC, all pointing
 * outward. Napoleon's theorem says the centroids of those three equilateral
 * triangles themselves form an equilateral triangle, the Napoleon triangle.
 *
 * For a directed side P -> Q the outward apex is
 *
 *   X = (P + Q) / 2 - s * (sqrt(3) / 2) * rot90(Q - P),
 *
 * where s is the sign of the signed area of ABC and rot90(x, y) = (-y, x).
 * The centroid of (P, Q, X) is simply (P + Q + X) / 3.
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
 *   - The original triangle is BLUE (active).
 *   - Each equilateral apex is PINK (highlight) while it is built.
 *   - Centroids are YELLOW (comparing) and the Napoleon triangle is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The construction works for outward and inward equilateral triangles.
 *   - The centroid triangle stays equilateral even for very skew originals.
 *   - A degenerate (collinear) input is reported rather than divided by zero.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 30;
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

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function midpoint(a: Pt, b: Pt): Pt {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function rot90(a: Pt): Pt {
    return [-a[1], a[0]];
}

function centroid(a: Pt, b: Pt, c: Pt): Pt {
    return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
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
        [6, 0],
        [2, 4],
    ];
    const a = triangle[0] ?? [0, 0];
    const b = triangle[1] ?? [4, 0];
    const c = triangle[2] ?? [2, 3];
    const vertices: Pt[] = [a, b, c];
    const labels = ["A", "B", "C"];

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

    const signedArea = cross(sub(b, a), sub(c, a)) / 2;
    const sign = Math.abs(signedArea) < EPS ? 0 : Math.sign(signedArea);

    const vertexEntities = (states: EntityState[] = ["active", "active", "active"]): VisualEntity[] =>
        vertices.map((p, i) => pointNode(`v-${i}`, p, states[i] ?? "active", labels[i] ?? String(i), "vertex"));
    const triangleEdges = (state: EntityState = "active"): VisualEdge[] => [
        lineEdge("side-ab", "v-0", "v-1", state, "AB"),
        lineEdge("side-bc", "v-1", "v-2", state, "BC"),
        lineEdge("side-ca", "v-2", "v-0", state, "CA"),
    ];

    yield emit(
        `Triangle A=(${a[0]}, ${a[1]}), B=(${b[0]}, ${b[1]}), C=(${c[0]}, ${c[1]}).`,
        0,
        vertexEntities(),
        triangleEdges(),
        { signedArea },
    );

    if (sign === 0) {
        yield emit("Degenerate triangle: the equilateral construction collapses, so the theorem has no interesting content here.", 0, vertexEntities(), triangleEdges(), { signedArea, degenerate: true });
        return;
    }

    yield emit(
        `Signed area ${signedArea.toFixed(3)} gives orientation s = ${sign > 0 ? "+1 (counterclockwise)" : "-1 (clockwise)"}; outward apexes use -s times the left normal.`,
        1,
        vertexEntities(),
        triangleEdges(),
        { signedArea, sign },
    );

    const sides: Array<{ p: Pt; q: Pt; third: Pt; id: string; label: string; line: number }> = [
        { p: a, q: b, third: c, id: "x", label: "X", line: 2 },
        { p: b, q: c, third: a, id: "y", label: "Y", line: 3 },
        { p: c, q: a, third: b, id: "z", label: "Z", line: 4 },
    ];

    const apexes = new Map<string, Pt>();
    const shownApexes: VisualEntity[] = [];
    for (const side of sides) {
        const dir = sub(side.q, side.p);
        const apex = add(midpoint(side.p, side.q), scale(rot90(dir), (-sign * Math.sqrt(3)) / 2));
        apexes.set(side.id, apex);
        shownApexes.push(pointNode(side.id, apex, "highlight", side.label, "apex"));
        const sideLength = dist(side.p, side.q);
        const lengths = [dist(side.p, apex), dist(apex, side.q), sideLength];
        const outward = Math.sign(cross(dir, sub(apex, side.p))) !== Math.sign(cross(dir, sub(side.third, side.p)));
        yield emit(
            `Equilateral on ${side.label === "X" ? "AB" : side.label === "Y" ? "BC" : "CA"}: apex ${side.label}=(${apex[0].toFixed(3)}, ${apex[1].toFixed(3)}), side lengths ${lengths.map((l) => l.toFixed(3)).join(", ")}, outward = ${outward}.`,
            side.line,
            [...vertexEntities(), ...shownApexes],
            [
                ...triangleEdges(),
                lineEdge(`eq-${side.id}-1`, side.id === "x" ? "v-0" : side.id === "y" ? "v-1" : "v-2", side.id, "highlight"),
                lineEdge(`eq-${side.id}-2`, side.id, side.id === "x" ? "v-1" : side.id === "y" ? "v-2" : "v-0", "highlight"),
            ],
            {
                apex: [apex[0], apex[1]],
                equilateral: Math.max(...lengths) - Math.min(...lengths) < 1e-6,
                outward,
            },
        );
    }

    const centroids: Pt[] = [
        centroid(a, b, apexes.get("x") ?? a),
        centroid(b, c, apexes.get("y") ?? b),
        centroid(c, a, apexes.get("z") ?? c),
    ];
    const centroidIds = ["g-x", "g-y", "g-z"];
    const centroidEntities = centroids.map((p, i) => pointNode(centroidIds[i] ?? `g-${i}`, p, "comparing", `G${i}`, "centroid"));
    yield emit(
        `Centroids: Gx=(${centroids[0]![0].toFixed(3)}, ${centroids[0]![1].toFixed(3)}), Gy=(${centroids[1]![0].toFixed(3)}, ${centroids[1]![1].toFixed(3)}), Gz=(${centroids[2]![0].toFixed(3)}, ${centroids[2]![1].toFixed(3)}).`,
        5,
        [...vertexEntities(), ...shownApexes, ...centroidEntities],
        [
            ...triangleEdges(),
            lineEdge("eq-x-1", "v-0", "x", "active"),
            lineEdge("eq-x-2", "x", "v-1", "active"),
            lineEdge("eq-y-1", "v-1", "y", "active"),
            lineEdge("eq-y-2", "y", "v-2", "active"),
            lineEdge("eq-z-1", "v-2", "z", "active"),
            lineEdge("eq-z-2", "z", "v-0", "active"),
        ],
        { centroids: centroids.flatMap((p) => [p[0], p[1]]) },
    );

    const pairDistances = [dist(centroids[0]!, centroids[1]!), dist(centroids[1]!, centroids[2]!), dist(centroids[2]!, centroids[0]!)];
    yield emit(
        `Pairwise centroid distances: ${pairDistances.map((d) => d.toFixed(6)).join(", ")}.`,
        6,
        [...vertexEntities(), ...shownApexes, ...centroidEntities],
        [
            ...triangleEdges(),
            lineEdge("nap-0", "g-x", "g-y", "comparing"),
            lineEdge("nap-1", "g-y", "g-z", "comparing"),
            lineEdge("nap-2", "g-z", "g-x", "comparing"),
        ],
        { distances: pairDistances },
    );

    const equilateral = Math.max(...pairDistances) - Math.min(...pairDistances) < 1e-6;
    yield emit(
        `All three distances agree${equilateral ? "" : " only up to rounding"}: the centroid triangle is${equilateral ? "" : " not"} equilateral.`,
        7,
        [...vertexEntities(["sorted", "sorted", "sorted"]), ...shownApexes, ...centroidEntities],
        [
            ...triangleEdges("idle"),
            lineEdge("nap-0", "g-x", "g-y", equilateral ? "path" : "error"),
            lineEdge("nap-1", "g-y", "g-z", equilateral ? "path" : "error"),
            lineEdge("nap-2", "g-z", "g-x", equilateral ? "path" : "error"),
        ],
        { equilateral, side: pairDistances[0] },
    );

    yield emit(
        `Answer: the Napoleon triangle Gx Gy Gz is equilateral with side ${pairDistances[0]!.toFixed(6)} for this input.`,
        8,
        [...vertexEntities(["sorted", "sorted", "sorted"]), ...shownApexes, ...centroidEntities],
        [
            ...triangleEdges("idle"),
            lineEdge("nap-0", "g-x", "g-y", "path"),
            lineEdge("nap-1", "g-y", "g-z", "path"),
            lineEdge("nap-2", "g-z", "g-x", "path"),
        ],
        { equilateral, side: pairDistances[0], originalArea: Math.abs(signedArea) },
    );
}

const module: AlgorithmModule = {
    id: "napoleon-theorem",
    name: "Napoleon's Theorem",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { triangle: [[0, 0], [6, 0], [2, 4]] },
    visualType: "point",
    run,
    pseudocode: [
        "read triangle A, B, C",
        "s <- sign of the signed area (orientation)",
        "on AB build the outward equilateral apex X",
        "on BC build the outward equilateral apex Y",
        "on CA build the outward equilateral apex Z",
        "centroids Gx <- (A + B + X) / 3, Gy <- (B + C + Y) / 3, Gz <- (C + A + Z) / 3",
        "measure the three pairwise distances of Gx, Gy, Gz",
        "all distances equal means the centroid triangle is equilateral",
        "answer: the equilateral Napoleon triangle Gx Gy Gz",
    ],
    education: {
        intuition:
            "Build an equilateral triangle on every side of a triangle, all facing outward. Mark the center of each new equilateral triangle. No matter how lopsided the original triangle is, those three centers form an equilateral triangle. The statement is a rotation argument in disguise: each centroid is an affine combination of the vertices with complex coefficients whose total angle advances by 60 degrees.",
        invariants: [
            "Each erected triangle has all three sides equal to the side it sits on.",
            "Each apex lies on the opposite side of its base line from the third original vertex.",
            "The centroid of (P, Q, X) is the average of the three points.",
        ],
        correctness:
            "Represent the plane by complex numbers and let omega be the primitive sixth root of unity. For a directed side P to Q the outward apex is an affine expression in P and Q with coefficient omega or its conjugate, fixed by the orientation. Summing the three centroid expressions, the coefficients of A, B and C become equal in magnitude, so the centroid triangle is a rotated and scaled copy of an equilateral triangle. Hence all three centroid distances are equal, which is exactly the theorem.",
        complexityRationale:
            "The construction evaluates three apexes, three centroids, and three distances, each from a constant number of arithmetic operations, so both time and space are constant.",
        uses: [
            "Classical triangle geometry demonstrations",
            "Warm-up for complex-number proofs of geometric theorems",
            "Generating aesthetically balanced triangle subdivisions",
        ],
        references: [
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America, 1967",
            "Yaglom, Geometric Transformations I, Mathematical Association of America, 1962",
        ],
        workedExample:
            "For A=(0,0), B=(6,0), C=(2,4) the signed area is positive, so the apexes are built on the right of each directed side. The equilateral on AB has apex (3, -5.196), the one on BC has apex (7.464, 5.464), and the one on CA has apex (-2.464, 3.732). Their centroids are (3, -1.732), (5.155, 3.155), and (-0.155, 2.577), whose pairwise distances all equal about 5.341.",
    },
};

export default module;
