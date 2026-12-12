/**
 * mean-value-coordinates.ts – Mean value coordinates (Floater)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mean value coordinates express a point v inside a polygon as a weighted
 * combination of its vertices. For each vertex p_i let d_i = |v - p_i| and let
 * α_i be the angle at v between p_i and p_{i+1}. Define
 *
 *   t_i = tan(α_i / 2)
 *   w_i = (t_{i-1} + t_i) / d_i
 *   λ_i = w_i / Σ w_j.
 *
 * The λ_i are positive, sum to one, and reproduce every linear function, so
 * Σ λ_i p_i = v. They vary smoothly as v moves, which makes them popular for
 * cage-based deformation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per query point
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Polygon vertices and the query point are nodes.
 *   - Spokes from the query to each vertex show the angles.
 *   - The vertex whose weight is being computed is YELLOW (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Partition of unity: Σ λ_i = 1.
 *   - Linear precision: Σ λ_i p_i = v.
 *   - On a triangle the coordinates equal the barycentric coordinates.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Compute mean value coordinates of v with respect to polygon. */
function meanValue(polygon: Pt[], v: Pt): number[] {
    const n = polygon.length;
    const d: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const p = polygon[i] ?? [0, 0];
        d.push(Math.hypot(p[0] - v[0], p[1] - v[1]));
    }
    // Query coincides with a vertex: return that vertex's unit coordinate.
    for (let i = 0; i < n; i += 1) {
        if (d[i]! < 1e-12) {
            return polygon.map((_, j) => (j === i ? 1 : 0));
        }
    }
    const tanHalf: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % n] ?? [0, 0];
        const ax = a[0] - v[0];
        const ay = a[1] - v[1];
        const bx = b[0] - v[0];
        const by = b[1] - v[1];
        const cross = ax * by - ay * bx;
        const dot = ax * bx + ay * by;
        const denom = d[i]! * d[(i + 1) % n]! + dot;
        tanHalf.push(Math.abs(denom) < 1e-12 ? 0 : cross / denom);
    }
    const weights: number[] = [];
    for (let i = 0; i < n; i += 1) {
        weights.push((tanHalf[(i - 1 + n) % n]! + tanHalf[i]!) / d[i]!);
    }
    const sum = weights.reduce((acc, w) => acc + w, 0);
    if (Math.abs(sum) < 1e-12) {
        return polygon.map(() => 1 / n);
    }
    return weights.map((w) => w / sum);
}

/** The mean value coordinates generator. Input: `{ polygon, point }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[]; point?: Pt } | null) ?? {};
    const polygon: Pt[] = task.polygon ?? [
        [0, 0],
        [4, 0],
        [5, 3],
        [2, 5],
        [-1, 3],
    ];
    const point: Pt = task.point ?? [2, 2];
    const n = polygon.length;
    const scale = 50;

    const entities: VisualEntity[] = polygon.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node",
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * scale,
        y: -y * scale,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));
    entities.push({
        id: "q",
        type: "node",
        label: "v",
        value: point,
        state: "highlight",
        x: point[0] * scale,
        y: -point[1] * scale,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    });

    const polygonEdges: VisualEdge[] = polygon.map((_, i) => ({
        id: `edge-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % n}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const spokes: VisualEdge[] = polygon.map((_, i) => ({
        id: `spoke-${i}`,
        sourceId: "q",
        targetId: `p-${i}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const d = polygon.map(([x, y]) => Math.hypot(x - point[0], y - point[1]));
    const angles: number[] = [];
    const tanHalf: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % n] ?? [0, 0];
        const ax = a[0] - point[0];
        const ay = a[1] - point[1];
        const bx = b[0] - point[0];
        const by = b[1] - point[1];
        const angle = Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by);
        angles.push(angle);
        const denom = d[i]! * d[(i + 1) % n]! + (ax * bx + ay * by);
        tanHalf.push(Math.abs(denom) < 1e-12 ? 0 : (ax * by - ay * bx) / denom);
    }
    const rawWeights = polygon.map(
        (_, i) => (tanHalf[(i - 1 + n) % n]! + tanHalf[i]!) / d[i]!,
    );
    const rawSum = rawWeights.reduce((acc, w) => acc + w, 0);
    const coords = rawWeights.map((w) => (Math.abs(rawSum) < 1e-12 ? 1 / n : w / rawSum));

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | number[]>,
        activeVertex = -1,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({
            ...entity,
            state:
                entity.id === `p-${activeVertex}`
                    ? "active"
                    : entity.id === "q"
                      ? "highlight"
                      : entity.state,
        })),
        edges: [
            ...polygonEdges.map((edge) => ({ ...edge })),
            ...spokes.map((edge) => ({
                ...edge,
                state: edge.id === `spoke-${activeVertex}` ? "comparing" : edge.state,
            })),
        ],
        description,
        codeLineNumber,
        layout: "point" as const,
        meta,
    });

    yield snapshot(
        `Mean value coordinates of v = (${point[0]}, ${point[1]}) in a ${n}-vertex polygon.`,
        0,
        { n },
    );
    step += 1;
    yield snapshot(
        `Distances d_i = |v - p_i|: [${d.map((x) => x.toFixed(3)).join(", ")}].`,
        1,
        { distances: d },
    );
    step += 1;
    yield snapshot(
        `Angles α_i at v: [${angles.map((a) => a.toFixed(3)).join(", ")}].`,
        2,
        { angles },
    );
    step += 1;
    yield snapshot(
        `Half-angle tangents t_i = tan(α_i / 2): [${tanHalf.map((t) => t.toFixed(4)).join(", ")}].`,
        3,
        { tanHalf },
    );
    step += 1;
    for (let i = 0; i < n; i += 1) {
        yield snapshot(
            `Vertex ${i}: w_${i} = (t_${(i - 1 + n) % n} + t_${i}) / d_${i} = ${rawWeights[i]!.toFixed(5)}.`,
            4,
            { index: i, weight: rawWeights[i]!, rawSum },
            i,
        );
        step += 1;
    }
    yield snapshot(
        `Normalize: λ_i = w_i / Σw = [${coords.map((c) => c.toFixed(5)).join(", ")}].`,
        5,
        { coordinates: coords },
    );
    step += 1;
    const sum = coords.reduce((acc, c) => acc + c, 0);
    const rx = coords.reduce((acc, c, i) => acc + c * (polygon[i]?.[0] ?? 0), 0);
    const ry = coords.reduce((acc, c, i) => acc + c * (polygon[i]?.[1] ?? 0), 0);
    yield snapshot(
        `Check: Σλ = ${sum.toFixed(9)} and Σλ p = (${rx.toFixed(9)}, ${ry.toFixed(9)}).`,
        6,
        { sum, reproducedX: rx, reproducedY: ry },
    );
    step += 1;
    yield snapshot(
        `Done: mean value coordinates λ = [${coords.map((c) => c.toFixed(5)).join(", ")}].`,
        7,
        { coordinates: coords },
    );
}

/** The mean value coordinates module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Mean value coordinates answer: how much does each polygon vertex contribute to the query point? A vertex gets a large weight when it is close and when the two rays around it open widely. Dividing the angle-dependent term by the distance combines both effects, and normalizing makes the weights a blend.",
        invariants: [
            "Every λ_i is positive when v lies inside a convex polygon.",
            "The coordinates sum to one: Σ λ_i = 1.",
            "Linear precision: Σ λ_i p_i = v, so constant and linear fields are reproduced exactly.",
        ],
        correctness:
            "Writing the angle half-tangent as tan(α/2) = sin α / (1 + cos α) shows t_i = cross_i / (|a||b| + a·b), which is exactly the signed form used. Floater proved that the resulting weights satisfy the three barycentric properties for any simple polygon containing v. Positivity follows because each angle is in (0, π), so each half-tangent is positive, and each d_i is positive. Partition of unity comes from the normalization, and linear precision follows from the identity Σ w_i (p_i - v) = 0, which telescopes around the polygon.",
        complexityRationale:
            "Each vertex contributes O(1) work for a distance, an angle, a half-tangent, and a weight, so a query is O(n). Storing the per-vertex arrays is O(n).",
        uses: [
            "Cage-based mesh deformation in computer graphics",
            "Transfinite interpolation and boundary-aware shape blending",
            "Smooth parameterization of points inside polygons",
        ],
        references: [
            "Floater, Mean value coordinates, Computer Aided Geometric Design, 2003",
            "Hormann and Floater, Mean value coordinates for arbitrary planar polygons, ACM TOG, 2006",
        ],
        workedExample:
            "For the unit square with v at its center, every d_i = √½ and every angle is 90°. Each half-tangent is tan 45° = 1, so w_i = (1 + 1) / √½ = 2√2 for all four vertices. Normalizing gives λ_i = ¼, and indeed ¼ of each corner is the center.",
    },

    id: "mean-value-coordinates",
    name: "Mean Value Coordinates",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [5, 3],
            [2, 5],
            [-1, 3],
        ],
        point: [2, 2],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with polygon vertices p_i and query point v",
        "distance d_i ← |v − p_i|",
        "angle α_i at v between p_i and p_{i+1}",
        "half-tangent t_i ← tan(α_i / 2)",
        "weight w_i ← (t_{i−1} + t_i) / d_i",
        "normalize λ_i ← w_i / Σ w",
        "check Σ λ_i = 1 and Σ λ_i p_i = v",
        "done: mean value coordinates λ",
    ],
};

export default module;
