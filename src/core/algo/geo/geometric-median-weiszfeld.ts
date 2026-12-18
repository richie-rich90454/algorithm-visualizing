/**
 * geometric-median-weiszfeld.ts – Geometric median by Weiszfeld's iteration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The geometric median of a point set minimizes the sum of Euclidean
 * distances to the points. Unlike the coordinate-wise mean it has no closed
 * form, so Weiszfeld's algorithm iterates a fixed-point map: each point is
 * weighted by the reciprocal of its distance to the current estimate, and the
 * estimate moves to the weighted average. Distant points receive small
 * weights, which pulls the estimate toward the middle of the crowd and makes
 * it resist outliers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · iterations) – each iteration touches every point once
 *   Space: O(n) for the points and the weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Data points are GRAY nodes (unvisited).
 *   - The current estimate is BLUE (active).
 *   - The final estimate is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The estimate stays inside the convex hull of the points.
 *   - The objective is convex, so a stationary point is a global minimum.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [4, 0],
    [0, 4],
    [4, 4],
    [2, 5],
];

function node(id: string, p: Pt, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: p,
        state,
        x: p[0] * 30,
        y: -p[1] * 30,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const pts: Pt[] =
        Array.isArray(task.points) && task.points.length > 0 ? task.points : DEFAULT_POINTS;
    const n = pts.length;

    const objective = (p: Pt): number =>
        pts.reduce((sum, q) => sum + Math.hypot(q[0] - p[0], q[1] - p[1]), 0);

    let estimate: Pt = [
        pts.reduce((sum, p) => sum + p[0], 0) / n,
        pts.reduce((sum, p) => sum + p[1], 0) / n,
    ];

    let step = 0;
    const frame = (
        line: number,
        description: string,
        estimateState: EntityState,
        extra: Record<string, number | number[] | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: [
            ...pts.map((p, index) => node(`p-${index}`, p, String(index), "unvisited")),
            node("estimate", estimate, "m", estimateState),
        ],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            iteration: extra.iteration ?? 0,
            estimate: [estimate[0], estimate[1]],
            objective: extra.objective ?? objective(estimate),
            moved: extra.moved ?? 0,
            converged: extra.converged ?? false,
        },
    });

    yield frame(0, "Start with the coordinate-wise average as the first estimate.", "active", {
        objective: objective(estimate),
    });
    step += 1;

    const maxIterations = 40;
    const tolerance = 1e-9;
    const epsilon = 1e-9;
    let iteration = 0;

    while (iteration < maxIterations) {
        const distances = pts.map((p) => Math.hypot(p[0] - estimate[0], p[1] - estimate[1]));
        yield frame(
            1,
            `Iteration ${iteration}: measured the distance from the estimate to every point.`,
            "comparing",
            { iteration, objective: distances.reduce((a, b) => a + b, 0) },
        );
        step += 1;

        const weights = distances.map((d) => 1 / Math.max(d, epsilon));
        yield frame(2, "Weighted each point by the reciprocal of its distance.", "comparing", {
            iteration,
        });
        step += 1;

        const weightSum = weights.reduce((a, b) => a + b, 0);
        const next: Pt = [
            pts.reduce((sum, p, i) => sum + (weights[i] ?? 0) * p[0], 0) / weightSum,
            pts.reduce((sum, p, i) => sum + (weights[i] ?? 0) * p[1], 0) / weightSum,
        ];

        const nearest = Math.min(...distances);
        yield frame(
            3,
            nearest < epsilon
                ? "The estimate sits on a point: the distance is clamped so the weights stay finite."
                : "No point coincides with the estimate: no clamping is needed.",
            "comparing",
            { iteration },
        );
        step += 1;

        const moved = Math.hypot(next[0] - estimate[0], next[1] - estimate[1]);
        estimate = next;
        yield frame(
            4,
            `Moved the estimate to the weighted average (${next[0].toFixed(3)}, ${next[1].toFixed(3)}).`,
            "active",
            {
                iteration,
                moved,
                objective: objective(estimate),
            },
        );
        step += 1;

        const converged = moved < tolerance;
        yield frame(
            4,
            converged
                ? `The estimate moved only ${moved.toExponential(2)}: converged.`
                : `The estimate moved ${moved.toFixed(4)}: keep iterating.`,
            converged ? "sorted" : "comparing",
            { iteration, moved, converged, objective: objective(estimate) },
        );
        step += 1;

        iteration += 1;
        if (converged) break;
    }

    yield frame(
        5,
        `Done: the geometric median is (${estimate[0].toFixed(4)}, ${estimate[1].toFixed(4)}) with total distance ${objective(estimate).toFixed(4)}.`,
        "sorted",
        {
            iteration,
            objective: objective(estimate),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The geometric median is the point that minimizes the total straight-line distance to a set of points. Weiszfeld's method starts at the mean and repeatedly replaces the estimate by a weighted average in which each point's weight is one over its distance to the current estimate. Points that are far away count less, so outliers cannot drag the result the way they drag the mean.",
        invariants: [
            "Every iterate is a convex combination of the input points, so it lies in their convex hull.",
            "The total distance never increases from one iteration to the next.",
            "At a fixed point the weighted average returns the same estimate.",
        ],
        correctness:
            "The objective is a sum of convex distance functions, hence convex. Weiszfeld's update is the first-order fixed-point condition of that objective: at a point where the update returns itself, the gradient sum of unit vectors toward the points is zero. For a convex function a zero gradient is a global minimum, so when the iteration converges it converges to a geometric median. The clamp on tiny distances keeps the update defined when the estimate lands exactly on an input point.",
        complexityRationale:
            "Each iteration computes n distances, n weights, and two weighted sums, all linear in n. Convergence is typically fast but the iteration count is data dependent, giving O(n · iterations) time. The points and the weight vector need O(n) space.",
        uses: [
            "Robust location estimation when samples contain outliers",
            "Facility placement that minimizes total travel distance",
            "Aggregating coordinates that resist a single bad reading",
        ],
        references: [
            "Weiszfeld, Sur les points terrestres les plus rapprochés d'un nombre donné de points, 1937",
            "Vardi and Zhang, The Multivariate L1-Median and Associated Data Depth, PNAS, 2000",
        ],
        workedExample:
            "For the square corners (0,0), (4,0), (0,4), (4,4) the mean is (2,2), which is also the geometric median by symmetry. Adding an outlier at (100,100) barely moves the median because its distance weight shrinks as the estimate approaches the square, while the mean jumps to (21.6,21.6).",
    },

    id: "geometric-median-weiszfeld",
    name: "Geometric Median (Weiszfeld)",
    category: "geometry",
    complexity: { time: "O(n · iterations)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the coordinate-wise average as the estimate",
        "measure each data point's distance to the estimate",
        "weight each point by the reciprocal of its distance",
        "guard against dividing by zero when the estimate hits a point",
        "move to the weighted average; stop when the move is below the tolerance",
        "done: the geometric median minimizes the total distance",
    ],
};

export default module;
