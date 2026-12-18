/**
 * morley-trisector-triangle.ts – Morley's Trisector Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * At each vertex of a triangle, cut the interior angle into three equal parts.
 * The two trisector rays nearest each side meet the corresponding rays from
 * the adjacent vertices, giving three points. Morley's theorem says those
 * three points always form an equilateral triangle, whatever the shape of the
 * original triangle.
 *
 * For a vertex V with neighbors P and Q:
 *   u = unit(P - V), w = unit(Q - V)
 *   angle = interior angle between u and w
 *   ray1 = rotate(u, angle / 3), ray2 = rotate(u, 2 * angle / 3)
 *
 * The construction only needs ray-ray intersections, so the whole algorithm
 * is exact up to floating point.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – a constant number of vector operations
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three triangle vertices are labeled A, B, C.
 *   - Trisector rays are drawn from each vertex to short helper nodes.
 *   - The three Morley points are GREEN (sorted) once constructed.
 *   - The Morley triangle edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The Morley triangle is equilateral for every non-degenerate triangle.
 *   - Its side length is smallest when the original triangle is nearly
 *     degenerate.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Pt, t: number): Pt => [a[0] * t, a[1] * t];
const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1];
const norm = (a: Pt): number => Math.hypot(a[0], a[1]);
const unit = (a: Pt): Pt => {
    const length = norm(a) || 1;
    return [a[0] / length, a[1] / length];
};
const distance = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function rotate(a: Pt, angle: number): Pt {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [a[0] * c - a[1] * s, a[0] * s + a[1] * c];
}

/**
 * The two trisector directions at a vertex, ordered from `towardFirst` to
 * `towardSecond`.
 */
function trisectors(vertex: Pt, first: Pt, second: Pt): { ray1: Pt; ray2: Pt; angle: number } {
    const u = unit(sub(first, vertex));
    const w = unit(sub(second, vertex));
    // Signed interior angle: the sign keeps the trisectors inside the angle
    // for clockwise triangles as well.
    const signed = Math.atan2(cross(u, w), dot(u, w));
    return {
        ray1: rotate(u, signed / 3),
        ray2: rotate(u, (2 * signed) / 3),
        angle: Math.abs(signed),
    };
}

/** Intersection of the rays o1 + t·d1 and o2 + s·d2, or null if parallel. */
function rayIntersect(o1: Pt, d1: Pt, o2: Pt, d2: Pt): Pt | null {
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < 1e-12) return null;
    const t = cross(sub(o2, o1), d2) / denominator;
    return add(o1, scale(d1, t));
}

/**
 * The Morley triangle generator.
 *
 * @param input `{ triangle }` – three vertices.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: Pt[] } | null) ?? {};
    const raw = task.triangle ?? [
        [0, 0],
        [6, 0],
        [2, 5],
    ];
    const triangle: Pt[] = raw.slice(0, 3).map(([x, y]) => [Number(x), Number(y)] as Pt);
    while (triangle.length < 3) triangle.push([0, 0]);

    const [A, B, C] = triangle as [Pt, Pt, Pt];
    const scalePx = 45;
    const span = Math.max(distance(A, B), distance(B, C), distance(C, A)) || 1;
    const rayLength = span * 1.4;

    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const nodeOf = (id: string, label: string, point: Pt, state: EntityState): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: point,
        state,
        x: point[0] * scalePx,
        y: -point[1] * scalePx,
        width: 0,
        height: 0,
        metadata: { px: Number(point[0].toFixed(6)), py: Number(point[1].toFixed(6)) },
    });

    const edgeOf = (
        id: string,
        source: string,
        target: string,
        state: EntityState,
    ): VisualEdge => ({
        id,
        sourceId: source,
        targetId: target,
        label: "",
        state,
        directed: false,
    });

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    const ids = ["A", "B", "C"];
    [A, B, C].forEach((point, index) => {
        nodes.push(nodeOf(`v-${index}`, ids[index] ?? String(index), point, "idle"));
    });
    edges.push(edgeOf("e-AB", "v-0", "v-1", "idle"));
    edges.push(edgeOf("e-BC", "v-1", "v-2", "idle"));
    edges.push(edgeOf("e-CA", "v-2", "v-0", "idle"));

    yield snapshot(0, "Triangle ABC: trisect each interior angle next.", {
        angleA: Number((trisectors(A, B, C).angle * (180 / Math.PI)).toFixed(3)),
    });

    const atA = trisectors(A, B, C);
    const atB = trisectors(B, C, A);
    const atC = trisectors(C, A, B);

    const addRays = (
        index: number,
        origin: Pt,
        rays: { ray1: Pt; ray2: Pt; angle: number },
        line: number,
    ): VisualFrame => {
        const label = ids[index] ?? String(index);
        nodes[index]!.state = "comparing";
        [rays.ray1, rays.ray2].forEach((direction, k) => {
            const end = add(origin, scale(direction, rayLength));
            const id = `ray-${label}-${k + 1}`;
            nodes.push(nodeOf(id, `${label}${k + 1}`, end, "visited"));
            edges.push(edgeOf(`e-${label}-${k + 1}`, `v-${index}`, id, "active"));
        });
        return snapshot(
            line,
            `Trisect angle ${label} (${((rays.angle * 180) / Math.PI).toFixed(2)} degrees) into three equal parts.`,
            {
                vertex: label,
                angle: Number(((rays.angle * 180) / Math.PI).toFixed(3)),
            },
        );
    };

    yield addRays(0, A, atA, 1);
    yield addRays(1, B, atB, 1);
    yield addRays(2, C, atC, 1);

    const morley: Array<{ id: string; point: Pt }> = [];
    const addMorley = (
        id: string,
        o1: Pt,
        d1: Pt,
        o2: Pt,
        d2: Pt,
        line: number,
        label: string,
    ): VisualFrame => {
        const point = rayIntersect(o1, d1, o2, d2) ?? [0, 0];
        morley.push({ id, point });
        nodes.push(nodeOf(id, label, point, "sorted"));
        return snapshot(
            line,
            `Intersect the two trisectors to get Morley point ${label} at (${point[0].toFixed(3)}, ${point[1].toFixed(3)}).`,
            {
                point: label,
                x: Number(point[0].toFixed(6)),
                y: Number(point[1].toFixed(6)),
            },
        );
    };

    yield addMorley("m-1", A, atA.ray1, B, atB.ray2, 2, "P");
    yield addMorley("m-2", B, atB.ray1, C, atC.ray2, 3, "Q");
    yield addMorley("m-3", C, atC.ray1, A, atA.ray2, 4, "R");

    edges.push(edgeOf("e-PQ", "m-1", "m-2", "path"));
    edges.push(edgeOf("e-QR", "m-2", "m-3", "path"));
    edges.push(edgeOf("e-RP", "m-3", "m-1", "path"));
    yield snapshot(
        5,
        "Join the three Morley points: by Morley's theorem the result is equilateral.",
        {
            vertices: morley.map((entry) => entry.id).join(","),
        },
    );

    const [P, Q, R] = morley;
    const sides: [number, number, number] = [
        distance(P?.point ?? [0, 0], Q?.point ?? [0, 0]),
        distance(Q?.point ?? [0, 0], R?.point ?? [0, 0]),
        distance(R?.point ?? [0, 0], P?.point ?? [0, 0]),
    ];
    for (const node of nodes) node.state = "sorted";
    yield snapshot(
        6,
        `Done: sides PQ = ${sides[0].toFixed(4)}, QR = ${sides[1].toFixed(4)}, RP = ${sides[2].toFixed(4)} are equal.`,
        { sides: sides.map((value) => Number(value.toFixed(6))) },
    );
}

/** The Morley triangle module, registered with the engine. */
const module: AlgorithmModule = {
    id: "morley-trisector-triangle",
    name: "Morley's Trisector Triangle",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [6, 0],
            [2, 5],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given triangle ABC, compute the interior angle at each vertex",
        "at each vertex draw the two rays that cut its angle into thirds",
        "intersect the trisector of A nearest AB with the trisector of B nearest BA -> P",
        "intersect the trisector of B nearest BC with the trisector of C nearest CB -> Q",
        "intersect the trisector of C nearest CA with the trisector of A nearest AC -> R",
        "join P, Q, R: Morley's theorem says the result is equilateral",
        "done: every pair of the three side lengths is equal",
    ],
    education: {
        intuition:
            "Three lines from each corner, each pair splitting the corner angle into thirds, create a small central triangle. The surprising fact is that it is always equilateral, even though the original triangle can be arbitrarily lopsided. The construction is a pure exercise in angles and line intersections.",
        invariants: [
            "Each trisector direction is obtained by rotating the previous side direction by one third of the interior angle.",
            "P, Q, and R each lie on two trisectors from adjacent vertices.",
            "The three rays at a vertex stay inside the triangle.",
        ],
        correctness:
            "Angle chasing shows that each angle of the central triangle equals 60 degrees. Around each Morley point the three rays form angles that are sums of thirds of the original angles, and those sums are constrained by the fact that the original angles add to 180 degrees. Solving the resulting linear relations gives 60 degrees for all three angles of PQR, so it is equilateral.",
        complexityRationale:
            "The construction performs a fixed number of trigonometric operations and three ray intersections regardless of the triangle, so time and space are constant.",
        uses: [
            "Classic demonstration in elementary geometry",
            "Teaching angle chasing and equilateral-triangle criteria",
            "Testbed for robust line-intersection code",
        ],
        references: [
            "Morley, 'On the metric geometry of the plane n-line', Transactions of the AMS 1 (1900)",
            "Coxeter and Greitzer, Geometry Revisited, Mathematical Association of America",
        ],
        workedExample:
            "For an equilateral triangle the trisectors are 20-degree rays and the central triangle is again equilateral. For a lopsided triangle such as angles 30, 60, 90 the Morley triangle is still equilateral but smaller. Measuring the three sides of PQR in any of these cases returns the same value.",
    },
};

export default module;
