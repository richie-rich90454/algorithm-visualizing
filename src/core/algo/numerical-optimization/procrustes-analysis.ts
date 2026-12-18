/**
 * procrustes-analysis.ts - Orthogonal Procrustes Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Procrustes analysis finds the rotation that best aligns one point set with
 * another. Centering both sets removes translation, and the optimal rotation
 * maximizes the correlation between them. In two dimensions that rotation has a
 * closed form: the angle whose cosine is the sum of dot products and whose sine
 * is the sum of cross products of the centered coordinates. The aligned points
 * are the rotated source set shifted onto the target centroid.
 *
 * The demo aligns a source shape with a rotated, translated copy and reports
 * the recovered angle and the residual before and after.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n points
 *   Space: O(n) for the aligned point set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Source points are blue, target points are grey, aligned points green.
 *   - One frame per stage: centroids, cross-covariance, angle, transform, residual.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_A: Pt[] = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0.5, 0.4],
];

function defaultB(): Pt[] {
    const phi = (30 * Math.PI) / 180;
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    return DEFAULT_A.map(([x, y]) => [c * x - s * y + 2, s * x + c * y + 1]);
}

function parsePoints(value: unknown): Pt[] | null {
    if (!Array.isArray(value)) return null;
    const out: Pt[] = [];
    for (const item of value) {
        if (!Array.isArray(item) || item.length < 2) return null;
        const x = Number(item[0]);
        const y = Number(item[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
        out.push([x, y]);
    }
    return out.length > 0 ? out : null;
}

const centroid = (pts: Pt[]): Pt => {
    const n = pts.length;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
};

const residual = (pts: Pt[], target: Pt[]): number => {
    let sum = 0;
    for (let i = 0; i < pts.length; i += 1) {
        const dx = pts[i]![0] - target[i]![0];
        const dy = pts[i]![1] - target[i]![1];
        sum += dx * dx + dy * dy;
    }
    return Math.sqrt(sum);
};

function makeNodes(
    points: Pt[],
    prefix: string,
    state: EntityState,
    bounds: { minX: number; minY: number },
): VisualEntity[] {
    return points.map(([x, y], i) => ({
        id: `${prefix}-${i}`,
        type: "node" as const,
        label: `${prefix}${i}`,
        value: `${x.toFixed(2)},${y.toFixed(2)}`,
        state,
        x: 90 + (x - bounds.minX) * 60,
        y: 340 - (y - bounds.minY) * 60,
        width: 0,
        height: 0,
        metadata: { index: i, px: x, py: y },
    }));
}

/** Orthogonal Procrustes alignment. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: unknown; b?: unknown } | null) ?? {};
    const parsedA = parsePoints(task.a);
    const parsedB = parsePoints(task.b);
    const A: Pt[] = parsedA ?? DEFAULT_A.map((p) => [...p] as Pt);
    const B: Pt[] = parsedB && parsedB.length === A.length ? parsedB : defaultB();

    const all = [...A, ...B];
    const bounds = {
        minX: Math.min(...all.map((p) => p[0])),
        minY: Math.min(...all.map((p) => p[1])),
    };

    let aligned: Pt[] = [];
    let angle = 0;
    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        showAligned = false,
    ): VisualFrame => {
        const entities = [
            ...makeNodes(A, "A", "idle", bounds),
            ...makeNodes(B, "B", "visited", bounds),
            ...(showAligned ? makeNodes(aligned, "F", "sorted", bounds) : []),
        ];
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "point",
            meta: { points: A.length, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(`Place ${A.length} source points A and target points B.`, 0, { phase: "setup" });

    const ca = centroid(A);
    const cb = centroid(B);
    yield emit(
        `Centroids: A at (${ca[0].toFixed(3)}, ${ca[1].toFixed(3)}), B at (${cb[0].toFixed(3)}, ${cb[1].toFixed(3)}).`,
        1,
        { ca, cb },
    );

    const Ac = A.map((p): Pt => [p[0] - ca[0], p[1] - ca[1]]);
    const Bc = B.map((p): Pt => [p[0] - cb[0], p[1] - cb[1]]);
    let m00 = 0;
    let m01 = 0;
    let m10 = 0;
    let m11 = 0;
    for (let i = 0; i < Ac.length; i += 1) {
        m00 += Ac[i]![0] * Bc[i]![0];
        m01 += Ac[i]![0] * Bc[i]![1];
        m10 += Ac[i]![1] * Bc[i]![0];
        m11 += Ac[i]![1] * Bc[i]![1];
    }
    yield emit(
        `Cross-covariance M = AᵀB = [[${m00.toFixed(3)}, ${m01.toFixed(3)}], [${m10.toFixed(3)}, ${m11.toFixed(3)}]].`,
        2,
        { m: [m00, m01, m10, m11] },
    );

    angle = Math.atan2(m01 - m10, m00 + m11);
    const angleDeg = (angle * 180) / Math.PI;
    yield emit(
        `Optimal rotation θ = atan2(M01 - M10, M00 + M11) = ${angleDeg.toFixed(3)} degrees.`,
        3,
        {
            angleDeg,
            theta: angle,
        },
    );

    const c = Math.cos(angle);
    const s = Math.sin(angle);
    aligned = A.map(([x, y]): Pt => {
        const dx = x - ca[0];
        const dy = y - ca[1];
        return [c * dx - s * dy + cb[0], s * dx + c * dy + cb[1]];
    });
    yield emit(
        `Rotate A by θ and translate its centroid onto B's centroid.`,
        4,
        { angleDeg, theta: angle },
        true,
    );

    const before = residual(A, B);
    const after = residual(aligned, B);
    yield emit(
        `Residual before ${before.toFixed(4)}, after ${after.toFixed(4)}.`,
        5,
        { residualBefore: before, residualAfter: after },
        true,
    );

    yield emit(
        `Done: recovered rotation ${angleDeg.toFixed(3)} degrees with residual ${after.toExponential(2)}.`,
        6,
        { angleDeg, residualAfter: after, improved: after <= before + 1e-12 },
        true,
    );
}

const module: AlgorithmModule = {
    id: "procrustes-analysis",
    name: "Procrustes Analysis",
    category: "numerical-optimization",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { a: DEFAULT_A, b: defaultB() },
    visualType: "point",
    run,
    education: {
        intuition:
            "Suppose you have two versions of the same shape, one slid and turned relative to the other. Move both so their centers coincide, then look at how the directions of the points pair up. The angle that makes the paired directions agree best is the answer: it maximizes the sum of dot products while balancing the leftover twist measured by cross products.",
        invariants: [
            "Centering removes translation before the rotation is chosen.",
            "The recovered rotation is orthogonal, so it preserves distances within the source set.",
            "The post-alignment residual is never larger than the raw residual for the optimal rotation.",
        ],
        correctness:
            "The squared residual expands to a constant minus twice the correlation between rotated source and target. Maximizing that correlation over rotations gives a trigonometric expression whose optimum is the atan2 of the cross-product and dot-product sums. Because the angle is stationary and the objective is a single sinusoid, it is the global maximum, and translating the aligned centroid onto the target centroid removes the remaining offset.",
        complexityRationale:
            "Computing the two centroids, the four covariance sums, and the aligned points each touch every point once, so time and space are linear in the number of points.",
        uses: [
            "Shape analysis and morphometrics",
            "Aligning measured coordinates with a model",
            "Factor analysis and matching point clouds",
        ],
        references: [
            "Schönemann, A generalized solution of the orthogonal Procrustes problem, 1966",
            "Gower and Dijksterhuis, Procrustes Problems, 2004",
        ],
        workedExample:
            "A unit square rotated by 30 degrees and shifted by (2, 1) is fed back in. Centering removes the shift, the cross-covariance yields atan2(sin 30, cos 30), and the recovered angle is 30 degrees with a residual near zero.",
    },
    pseudocode: [
        "place the source points A and the target points B",
        "compute the centroid of each point set",
        "form the cross-covariance M = (A - meanA)ᵀ (B - meanB)",
        "the optimal rotation is θ = atan2(M01 - M10, M00 + M11)",
        "rotate A by θ and translate so its centroid lands on B's centroid",
        "measure the residual before and after",
        "done: report the recovered rotation and residual",
    ],
};

export default module;
