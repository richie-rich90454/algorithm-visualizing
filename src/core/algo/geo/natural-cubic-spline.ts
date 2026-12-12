/**
 * natural-cubic-spline.ts - Natural Cubic Spline
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Interpolate knots (x_i, y_i) with a piecewise cubic that is twice
 * continuously differentiable. Writing M_i for the second derivative at knot
 * i, the natural boundary conditions M_0 = M_{n-1} = 0 and slope continuity
 * give the tridiagonal system
 *
 *   h_{i-1} M_{i-1} + 2(h_{i-1} + h_i) M_i + h_i M_{i+1}
 *       = 6 ( (y_{i+1}-y_i)/h_i - (y_i-y_{i-1})/h_{i-1} )
 *
 * which the Thomas algorithm solves in linear time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for the solve plus O(n * samples) to draw
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Knots are GREEN (sorted).
 *   - The knot being processed is YELLOW (comparing).
 *   - Sampled curve points are BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The spline passes through every knot.
 *   - Data lying on a straight line reproduces that line exactly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SAMPLES_PER_INTERVAL = 8;

/** Node entity for a point, scaled to logical pixels. */
function makeNode(id: string, label: string, x: number, y: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x: x * 60,
        y: -y * 60,
        width: 0,
        height: 0,
        metadata: {},
    };
}

/**
 * The Natural Cubic Spline generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Array<[number, number]> } | null) ?? {};
    const rawPoints: Array<[number, number]> = task.points ?? [
        [0, 0],
        [1, 2],
        [2, 1],
        [3, 3],
        [4, 2],
    ];
    const points = [...rawPoints].sort((a, b) => a[0] - b[0]);
    const n = points.length;

    let step = 0;
    const knotEntities: VisualEntity[] = points.map(([x, y], index) =>
        makeNode(`k-${index}`, String(index), x, y, "sorted"),
    );
    const curveEntities: VisualEntity[] = [];
    const edges: VisualFrame["edges"] = [];
    let previousSample: string | null = null;

    yield {
        stepNumber: step,
        entities: knotEntities.map((e) => ({ ...e })),
        edges: [],
        description: `Set up ${n} knots sorted by x with spacing h_i.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { knots: n },
    };
    step += 1;

    if (n < 2) {
        yield {
            stepNumber: step,
            entities: knotEntities.map((e) => ({ ...e })),
            edges: [],
            description: "Fewer than two knots - the spline is just the knot.",
            codeLineNumber: 6,
            layout: "point",
            meta: { curve: points },
        };
        return;
    }

    const h: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
        h.push((points[i + 1]?.[0] ?? 0) - (points[i]?.[0] ?? 0));
    }

    const M = new Array<number>(n).fill(0);
    yield {
        stepNumber: step,
        entities: knotEntities.map((e, index) =>
            index === 0 || index === n - 1 ? { ...e, state: "comparing" as const } : { ...e },
        ),
        edges: [],
        description: "Natural boundary conditions: M[0] = 0 and M[n-1] = 0.",
        codeLineNumber: 1,
        layout: "point",
        meta: { ends: [0, n - 1] },
    };
    step += 1;

    const interior = n - 2;
    if (interior > 0) {
        const lower = new Array<number>(interior).fill(0);
        const diag = new Array<number>(interior).fill(0);
        const upper = new Array<number>(interior).fill(0);
        const rhs = new Array<number>(interior).fill(0);

        for (let k = 0; k < interior; k += 1) {
            const i = k + 1;
            const hi = h[i] ?? 0;
            const hm = h[i - 1] ?? 0;
            lower[k] = hm;
            diag[k] = 2 * (hm + hi);
            upper[k] = hi;
            const slopeRight = ((points[i + 1]?.[1] ?? 0) - (points[i]?.[1] ?? 0)) / (hi || 1);
            const slopeLeft = ((points[i]?.[1] ?? 0) - (points[i - 1]?.[1] ?? 0)) / (hm || 1);
            rhs[k] = 6 * (slopeRight - slopeLeft);

            yield {
                stepNumber: step,
                entities: knotEntities.map((e, index) =>
                    index === i ? { ...e, state: "comparing" as const } : { ...e },
                ),
                edges: [],
                description: `Knot ${i}: slope must match from both sides (continuity equation).`,
                codeLineNumber: 2,
                layout: "point",
                meta: { i },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: knotEntities.map((e, index) =>
                    index === i ? { ...e, state: "comparing" as const } : { ...e },
                ),
                edges: [],
                description: `${hm.toFixed(2)} M[${i - 1}] + ${(2 * (hm + hi)).toFixed(2)} M[${i}] + ${hi.toFixed(2)} M[${i + 1}] = ${rhs[k]?.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { i, rhs: rhs[k] ?? 0 },
            };
            step += 1;
        }

        // Thomas algorithm: forward elimination, then back substitution.
        for (let k = 1; k < interior; k += 1) {
            const factor = (lower[k] ?? 0) / (diag[k - 1] || 1);
            diag[k] = (diag[k] ?? 0) - factor * (upper[k - 1] ?? 0);
            rhs[k] = (rhs[k] ?? 0) - factor * (rhs[k - 1] ?? 0);
        }
        const solution = new Array<number>(interior).fill(0);
        for (let k = interior - 1; k >= 0; k -= 1) {
            const below = k + 1 < interior ? (upper[k] ?? 0) * (solution[k + 1] ?? 0) : 0;
            solution[k] = ((rhs[k] ?? 0) - below) / (diag[k] || 1);
        }

        for (let k = 0; k < interior; k += 1) {
            const i = k + 1;
            M[i] = solution[k] ?? 0;
            yield {
                stepNumber: step,
                entities: knotEntities.map((e, index) =>
                    index === i ? { ...e, state: "active" as const } : { ...e },
                ),
                edges: [],
                description: `Back substitution gives M[${i}] = ${(M[i] ?? 0).toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { i, secondDerivative: M[i] ?? 0 },
            };
            step += 1;
        }
    }

    const evaluate = (i: number, x: number): number => {
        const [xi, yi] = points[i] ?? [0, 0];
        const [xj, yj] = points[i + 1] ?? [0, 0];
        const hi = h[i] || 1;
        const mi = M[i] ?? 0;
        const mj = M[i + 1] ?? 0;
        const left = xj - x;
        const right = x - xi;
        return (
            (mi * left ** 3) / (6 * hi) +
            (mj * right ** 3) / (6 * hi) +
            (yi - (mi * hi * hi) / 6) * (left / hi) +
            (yj - (mj * hi * hi) / 6) * (right / hi)
        );
    };

    for (let i = 0; i < n - 1; i += 1) {
        yield {
            stepNumber: step,
            entities: [
                ...knotEntities.map((e, index) =>
                    index === i || index === i + 1 ? { ...e, state: "active" as const } : { ...e },
                ),
                // Include the samples drawn so far: the edge list carries the
                // polyline, and every edge must reference an entity here.
                ...curveEntities.map((e) => ({ ...e })),
            ],
            edges: edges.map((e) => ({ ...e })),
            description: `Interval ${i}: endpoints and M[${i}], M[${i + 1}] determine the cubic.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { interval: i },
        };
        step += 1;

        const start = i === 0 ? 0 : 1;
        for (let t = start; t <= SAMPLES_PER_INTERVAL; t += 1) {
            const x = (points[i]?.[0] ?? 0) + ((h[i] ?? 0) * t) / SAMPLES_PER_INTERVAL;
            const y = evaluate(i, x);
            const id = `s-${i}-${t}`;
            curveEntities.push(makeNode(id, "", x, y, "path"));
            if (previousSample) {
                edges.push({
                    id: `e-${previousSample}-${id}`,
                    sourceId: previousSample,
                    targetId: id,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            previousSample = id;
        }

        yield {
            stepNumber: step,
            entities: [...knotEntities.map((e) => ({ ...e })), ...curveEntities.map((e) => ({ ...e }))],
            edges: edges.map((e) => ({ ...e })),
            description: `Sample interval ${i} at ${SAMPLES_PER_INTERVAL + 1} points along the cubic.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { interval: i, samples: curveEntities.length },
        };
        step += 1;
    }

    const curve = curveEntities.map((entity) => {
        const value = entity.value as [number, number];
        return [value[0], value[1]];
    });

    yield {
        stepNumber: step,
        entities: [...knotEntities.map((e) => ({ ...e })), ...curveEntities.map((e) => ({ ...e }))],
        edges: edges.map((e) => ({ ...e })),
        description: `Finished spline through ${n} knots, sampled at ${curve.length} points.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { knots: points, curve, secondDerivatives: M },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a thin elastic beam pinned at each knot. The natural cubic spline is the shape that minimizes bending energy, which is why its second derivative is continuous and vanishes at the two free ends. Solving for the second derivatives is the whole problem; once they are known, each interval is an ordinary cubic.",
        invariants: [
            "The spline equals y_i at every knot x_i.",
            "The first and second derivatives are continuous at interior knots.",
            "The second derivative is zero at both endpoints (natural boundary).",
        ],
        correctness:
            "The continuity equations are exactly the conditions that the left and right cubic pieces share slope at each interior knot. With the two natural end conditions the system has n unknowns and n independent equations, and its matrix is strictly diagonally dominant, so the Thomas algorithm finds the unique solution. Substituting M into the Hermite form gives a cubic that matches both the value and the second derivative at each end of the interval.",
        complexityRationale:
            "Building the system touches each knot once, and forward elimination plus back substitution is linear for a tridiagonal matrix. Sampling adds a constant number of evaluations per interval, so the total is linear in the knot count. Storage is a handful of n-length arrays.",
        uses: [
            "Smooth interpolation of measured data",
            "Animation and motion paths with continuous acceleration",
            "Font outlines and CAD curves",
        ],
        references: [
            "Burden and Faires, Numerical Analysis, Chapter 3",
            "de Boor, A Practical Guide to Splines, 1978",
        ],
        workedExample:
            "For knots (0,1), (1,3), (2,5), the data lie on y = 2x + 1, so every right-hand side is zero and M = (0, 0, 0). The interpolant is exactly the straight line, which the samples reproduce.",
    },
    id: "natural-cubic-spline",
    name: "Natural Cubic Spline",
    category: "geometry",
    complexity: { time: "O(n \u00b7 samples)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 2],
            [2, 1],
            [3, 3],
            [4, 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up knots sorted by x with spacing h_i",
        "natural spline: second derivatives at both ends are zero",
        "at each interior knot, the slope matches from both sides",
        "h_{i-1} M_{i-1} + 2(h_{i-1}+h_i) M_i + h_i M_{i+1} = 6(slope difference)",
        "solve the tridiagonal system for the second derivatives M_i",
        "on each interval, endpoints and M_i determine the cubic",
        "sample the cubic; the curve passes through every knot",
    ],
};

export default module;
