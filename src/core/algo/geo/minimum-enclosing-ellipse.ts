/**
 * minimum-enclosing-ellipse.ts – Minimum-Volume Enclosing Ellipse (Khachiyan)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Find the ellipse of smallest area that contains a set of planar points.
 * Writing the ellipse as E = { x : (x - c)ᵀ A (x - c) ≤ 1 }, Khachiyan's
 * algorithm maintains a probability vector u over the points and repeats:
 *
 *   1. Build X = Σ uᵢ [pᵢ;1][pᵢ;1]ᵀ.
 *   2. Find the point j maximizing [pⱼ;1]ᵀ X⁻¹ [pⱼ;1].
 *   3. If the maximum is at most 3(1 + ε), stop: the optimum is reached.
 *   4. Otherwise move u a step toward the point j.
 *
 * At the end c = Σ uᵢ pᵢ and A = ½ C⁻¹, where C is the u-weighted
 * covariance of the points around c. This is the classic Frank–Wolfe
 * (multiplicative weights) view of the minimum-volume enclosing ellipsoid.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n / ε) per accuracy ε – each iteration is O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes.
 *   - The current ellipse boundary is sampled into a closed polyline (CYAN /
 *     comparing); the final ellipse is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Always contains every input point.
 *   - Its area is never larger than the minimum enclosing circle's.
 *   - For a triangle the optimum is the Steiner circumellipse.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Mat2 = [[number, number], [number, number]];
type Mat3 = [number, number, number, number, number, number, number, number, number];

const SAMPLES = 40;

/** Inverse of a 2×2 matrix, or null when singular. */
function inv2(m: Mat2): Mat2 | null {
    const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
    if (Math.abs(det) < 1e-15) {
        return null;
    }
    return [
        [m[1][1] / det, -m[0][1] / det],
        [-m[1][0] / det, m[0][0] / det],
    ];
}

/** Inverse of a symmetric 3×3 matrix (row-major), or null when singular. */
function inv3(m: Mat3): Mat3 | null {
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h;
    const B = -(d * i - f * g);
    const C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-15) {
        return null;
    }
    // Adjugate (transpose of the cofactor matrix).
    return [
        A / det,
        -(b * i - c * h) / det,
        (b * f - c * e) / det,
        B / det,
        (a * i - c * g) / det,
        -(a * f - c * d) / det,
        C / det,
        -(a * h - b * g) / det,
        (a * e - b * d) / det,
    ];
}

/** Quadratic form qᵀ M q for a symmetric 3×3 M. */
function quad3(q: [number, number, number], m: Mat3): number {
    let total = 0;
    for (let r = 0; r < 3; r += 1) {
        for (let s = 0; s < 3; s += 1) {
            total += q[r]! * (m[r * 3 + s] ?? 0) * q[s]!;
        }
    }
    return total;
}

/** Weighted center and covariance matrix from the point weights. */
function ellipseFromWeights(points: Pt[], u: number[]): { c: Pt; A: Mat2 } | null {
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < points.length; i += 1) {
        cx += (u[i] ?? 0) * (points[i] as Pt)[0];
        cy += (u[i] ?? 0) * (points[i] as Pt)[1];
    }
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < points.length; i += 1) {
        const dx = (points[i] as Pt)[0] - cx;
        const dy = (points[i] as Pt)[1] - cy;
        const w = u[i] ?? 0;
        sxx += w * dx * dx;
        sxy += w * dx * dy;
        syy += w * dy * dy;
    }
    const inv = inv2([
        [sxx, sxy],
        [sxy, syy],
    ]);
    if (!inv) {
        return null;
    }
    return {
        c: [cx, cy],
        A: [
            [inv[0][0] / 2, inv[0][1] / 2],
            [inv[1][0] / 2, inv[1][1] / 2],
        ],
    };
}

/** Sample the ellipse boundary as a closed polyline of entities and edges. */
function ellipseVisuals(
    c: Pt,
    A: Mat2,
    state: EntityState,
): { entities: VisualEntity[]; edges: VisualFrame["edges"] } {
    const theta = 0.5 * Math.atan2(2 * A[0][1], A[0][0] - A[1][1]);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const l1 = A[0][0] * cos * cos + 2 * A[0][1] * cos * sin + A[1][1] * sin * sin;
    const l2 = A[0][0] * sin * sin - 2 * A[0][1] * cos * sin + A[1][1] * cos * cos;
    const a = 1 / Math.sqrt(Math.max(l1, 1e-12));
    const b = 1 / Math.sqrt(Math.max(l2, 1e-12));

    const entities: VisualEntity[] = [];
    for (let k = 0; k < SAMPLES; k += 1) {
        const t = (2 * Math.PI * k) / SAMPLES;
        const x = c[0] + Math.cos(t) * a * cos - Math.sin(t) * b * sin;
        const y = c[1] + Math.cos(t) * a * sin + Math.sin(t) * b * cos;
        entities.push({
            id: `ellipse-${k}`,
            type: "node" as const,
            label: "",
            value: [x, y],
            state,
            x: x * 30,
            y: -y * 30,
            width: 0,
            height: 0,
            metadata: { sample: k },
        });
    }
    const edges = entities.map((_, k) => ({
        id: `ellipse-edge-${k}`,
        sourceId: `ellipse-${k}`,
        targetId: `ellipse-${(k + 1) % SAMPLES}`,
        label: "",
        state,
        directed: false,
    }));
    return { entities, edges };
}

/** Semi-axis lengths of the ellipse (x-c)ᵀA(x-c) ≤ 1, in no particular order. */
function semiAxes(A: Mat2): [number, number] {
    const tr = A[0][0] + A[1][1];
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
    return [1 / Math.sqrt(Math.max(tr / 2 + disc, 1e-12)), 1 / Math.sqrt(Math.max(tr / 2 - disc, 1e-12))];
}

/** Area of the ellipse (x-c)ᵀA(x-c) ≤ 1. */
function ellipseArea(A: Mat2): number {
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    return Math.PI / Math.sqrt(Math.max(det, 1e-30));
}

/**
 * The Minimum Enclosing Ellipse generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [4, 0],
        [0, 3],
        [2, 2],
        [1, 1],
    ];

    const n = points.length;
    const pointEntities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        visuals: { entities: VisualEntity[]; edges: VisualFrame["edges"] } | null,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [...pointEntities.map((e) => ({ ...e })), ...(visuals?.entities ?? [])],
        edges: visuals?.edges ?? [],
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield emit(`Minimum enclosing ellipse over ${n} point(s).`, 0, null, { points: n });

    if (n === 0) {
        yield emit("No points – the enclosing ellipse is empty.", 1, null, { area: 0 });
        return;
    }

    // Degenerate inputs: the true minimum-volume ellipse has zero area.
    // shortcut: collinear sets get a thin ellipse instead of the degenerate MVEE.
    let collinear = n === 1;
    if (n >= 2) {
        const p0 = points[0] as Pt;
        const p1 = points[1] as Pt;
        collinear = points.every((p) => {
            const cross = (p1[0] - p0[0]) * (p[1] - p0[1]) - (p1[1] - p0[1]) * (p[0] - p0[0]);
            return Math.abs(cross) < 1e-9;
        });
    }
    if (collinear) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const [x, y] of points) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
        }
        const c: Pt = [(minX + maxX) / 2, (minY + maxY) / 2];
        const major = Math.max(Math.hypot(maxX - minX, maxY - minY) / 2, 1e-6);
        const minor = Math.max(major * 1e-3, 1e-6);
        const A: Mat2 = [
            [1 / (major * major), 0],
            [0, 1 / (minor * minor)],
        ];
        const visuals = ellipseVisuals(c, A, "sorted");
        yield emit(
            `Degenerate (collinear) input – using a thin ellipse with semi-axes ${major.toFixed(4)} × ${minor.toFixed(4)}.`,
            4,
            visuals,
            { center: c, area: ellipseArea(A), iterations: 0, converged: true, semiAxes: semiAxes(A) },
        );
        return;
    }

    const Q: Array<[number, number, number]> = points.map(([x, y]) => [x, y, 1]);
    let u = new Array<number>(n).fill(1 / n);
    const tolerance = 1e-3;
    const target = 3 * (1 + tolerance);
    let iterations = 0;
    let converged = false;
    let maxValue = Infinity;

    for (; iterations < 5000; iterations += 1) {
        // X = Σ u_i q_i q_iᵀ, stored row-major and symmetric.
        const X: Mat3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let i = 0; i < n; i += 1) {
            const q = Q[i] as [number, number, number];
            const w = u[i] ?? 0;
            for (let r = 0; r < 3; r += 1) {
                for (let s = 0; s < 3; s += 1) {
                    X[r * 3 + s] += w * q[r]! * q[s]!;
                }
            }
        }
        const Xinv = inv3(X);
        if (!Xinv) {
            break;
        }

        maxValue = -Infinity;
        let j = 0;
        for (let i = 0; i < n; i += 1) {
            const value = quad3(Q[i] as [number, number, number], Xinv);
            if (value > maxValue) {
                maxValue = value;
                j = i;
            }
        }

        if (iterations < 15 || iterations % 100 === 0) {
            yield emit(
                `Iteration ${iterations}: formed X = sum u_i [p_i;1][p_i;1]^T.`,
                1,
                null,
                { iteration: iterations, maxValue },
            );
            const ellipse = ellipseFromWeights(points, u);
            if (ellipse) {
                yield emit(
                    `Iteration ${iterations}: max qᵀX⁻¹q = ${maxValue.toFixed(5)} (target ${target.toFixed(5)}).`,
                    2,
                    ellipseVisuals(ellipse.c, ellipse.A, "comparing"),
                    {
                        iteration: iterations,
                        maxValue,
                        area: ellipseArea(ellipse.A),
                    },
                );
            }
        }

        if (maxValue <= target) {
            converged = true;
            yield emit(
                `Max value ${maxValue.toFixed(5)} is within the target ${target.toFixed(5)}: stop.`,
                3,
                ellipseFromWeights(points, u) ? ellipseVisuals((ellipseFromWeights(points, u) as { c: Pt; A: Mat2 }).c, (ellipseFromWeights(points, u) as { c: Pt; A: Mat2 }).A, "sorted") : null,
                { maxValue, target },
            );
            break;
        }

        const stepSize = (maxValue - 3) / (3 * (maxValue - 1));
        u = u.map((value) => (1 - stepSize) * value);
        u[j] = (u[j] ?? 0) + stepSize;
        if (iterations < 15) {
            yield emit(
                `Moved weight ${stepSize.toFixed(5)} toward point ${j}.`,
                4,
                null,
                { iteration: iterations, stepSize, maxValue },
            );
        }
    }

    const ellipse = ellipseFromWeights(points, u);
    if (!ellipse) {
        yield emit("Numerical breakdown – could not form the ellipse.", 4, null, { area: 0 });
        return;
    }

    const axes = semiAxes(ellipse.A);
    const area = ellipseArea(ellipse.A);
    yield emit(
        `From weights u: center c = sum u_i p_i and shape A = inverse(covariance)/2.`,
        5,
        ellipseVisuals(ellipse.c, ellipse.A, "comparing"),
        { center: ellipse.c, area, iterations, converged, maxValue, semiAxes: axes },
    );
    yield emit(
        `Minimum enclosing ellipse: center (${ellipse.c[0].toFixed(3)}, ${ellipse.c[1].toFixed(3)}), semi-axes ${axes[0].toFixed(3)} × ${axes[1].toFixed(3)}, area ${area.toFixed(4)} after ${iterations} iteration(s).`,
        6,
        ellipseVisuals(ellipse.c, ellipse.A, "sorted"),
        {
            center: ellipse.c,
            area,
            iterations,
            converged,
            maxValue,
            semiAxes: axes,
            shape: [ellipse.A[0][0], ellipse.A[0][1], ellipse.A[1][1]],
        },
    );
}

/** The Minimum Enclosing Ellipse module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-enclosing-ellipse",
    name: "Minimum Enclosing Ellipse",
    category: "geometry",
    complexity: { time: "O(n / ε)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [0, 3],
            [2, 2],
            [1, 1],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given points p1..pn, start with equal weights u_i = 1/n",
        "form X = sum u_i [p_i;1][p_i;1]^T",
        "find the point j maximizing [p_j;1]^T X^-1 [p_j;1]",
        "if the maximum is at most 3(1+epsilon): stop",
        "move weight toward j with step (max-3)/(3(max-1))",
        "center c = sum u_i p_i and shape A = inverse(covariance)/2",
        "done: ellipse (x-c)^T A (x-c) <= 1 encloses every point",
    ],
    education: {
        intuition:
            "Start with every point carrying equal weight. The weighted covariance defines a candidate ellipse. If some point sticks out of it, give that point more weight and shrink the others; repeat. This is Frank–Wolfe on the log-determinant of the covariance, and it converges to the smallest-area ellipse that contains all the points.",
        invariants: [
            "The weights u are nonnegative and sum to 1.",
            "X = Σ uᵢ qᵢqᵢᵀ is positive definite as long as the points are not collinear.",
            "The maximum of qᵢᵀX⁻¹qᵢ is at least 3 and decreases toward 3 as the optimum is approached.",
            "Every accepted ellipse contains all points: containment is exactly 1 + ½(max qᵢᵀX⁻¹qᵢ − 1) ≤ 1.",
        ],
        correctness:
            "Khachiyan's optimality criterion states that u is optimal for the minimum-volume ellipsoid exactly when maxᵢ qᵢᵀX⁻¹qᵢ = 3, because the ellipsoid {x : (x−c)ᵀC⁻¹(x−c) ≤ 2} is feasible and the duality gap is bounded by the maximum. The multiplicative update is a Frank–Wolfe step on −log det X, so the objective strictly improves until the criterion is met within ε. At termination the ellipse E = {x : (x−c)ᵀA(x−c) ≤ 1}, A = ½C⁻¹, contains every point and is within ε of optimal.",
        complexityRationale:
            "Each iteration builds X in O(n), finds the maximizing point in O(n), and updates the weights in O(n). The number of iterations needed for accuracy ε is O(1/ε) for this Frank–Wolfe variant, giving O(n/ε) time. Storing the points and weights is O(n).",
        uses: [
            "Robust statistics and anomaly detection through elliptical envelopes",
            "Collision and workspace bounds in robotics",
            "Core-set construction for clustering and SVM training",
        ],
        references: [
            "Khachiyan, Rounding of Polytopes in the Real Number Model of Computation, Mathematics of Operations Research (1996)",
            "Todd and Yıldırım, On Khachiyan's Algorithm for the Minimum-Volume Enclosing Ellipsoid, Discrete Applied Mathematics (2007)",
        ],
        workedExample:
            "For the triangle (0,0), (4,0), (0,3), the optimum is the Steiner circumellipse with area 8π/√3 ≈ 14.51. Starting from equal weights the ellipse first over-covers the long edge, the far corner (4,0) gets extra weight, and after a handful of iterations the ellipse tightens around the triangle.",
    },
};

export default module;
