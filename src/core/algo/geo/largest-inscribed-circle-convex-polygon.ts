/**
 * largest-inscribed-circle-convex-polygon.ts – Largest Inscribed Circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The largest circle inside a convex polygon is the Chebyshev center problem:
 * maximize the distance from a point to the boundary. For a trial radius r,
 * shrink every edge inward by r and intersect the resulting half-planes; the
 * circle fits exactly when the shrunk polygon is nonempty. Binary search on r
 * finds the largest feasible radius, and the center is a point of the final
 * shrunk polygon.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n) with n polygon edges
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The original polygon is drawn in GRAY (idle).
 *   - The inward-offset polygon is BLUE (active) when feasible, RED (error)
 *     when empty.
 *   - The candidate center is YELLOW (comparing); the final center is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POLYGON: Pt[] = [
    [0, 0],
    [6, 1],
    [5, 5],
    [2, 6],
    [-1, 3],
];
const ITERATIONS = 16;

function cross(origin: Pt, a: Pt, b: Pt): number {
    return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

function area(polygon: Pt[]): number {
    let total = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];
        total += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(total) / 2;
}

function centroid(polygon: Pt[]): Pt {
    let x = 0;
    let y = 0;
    for (const point of polygon) {
        x += point[0];
        y += point[1];
    }
    return [x / polygon.length, y / polygon.length];
}

function intersect(prev: Pt, cur: Pt, ax: number, ay: number, dx: number, dy: number): Pt {
    const f = (point: Pt) => dx * (point[1] - ay) - dy * (point[0] - ax);
    const fp = f(prev);
    const fc = f(cur);
    const denominator = fc - fp;
    const s = Math.abs(denominator) < 1e-12 ? 0 : -fp / denominator;
    return [prev[0] + (cur[0] - prev[0]) * s, prev[1] + (cur[1] - prev[1]) * s];
}

/** Clip a convex polygon by the half-plane left of the edge offset inward by r. */
function shrinkEdge(polygon: Pt[], a: Pt, b: Pt, r: number): Pt[] {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    if (length < 1e-12) {
        return polygon;
    }
    const ax = a[0] - (dy / length) * r;
    const ay = a[1] + (dx / length) * r;
    const inside = (point: Pt) => dx * (point[1] - ay) - dy * (point[0] - ax) >= -1e-9;
    const output: Pt[] = [];
    for (let i = 0; i < polygon.length; i += 1) {
        const cur = polygon[i] ?? [0, 0];
        const prev = polygon[(i - 1 + polygon.length) % polygon.length] ?? [0, 0];
        const curIn = inside(cur);
        const prevIn = inside(prev);
        if (curIn) {
            if (!prevIn) {
                output.push(intersect(prev, cur, ax, ay, dx, dy));
            }
            output.push(cur);
        } else if (prevIn) {
            output.push(intersect(prev, cur, ax, ay, dx, dy));
        }
    }
    return output;
}

function shrink(polygon: Pt[], r: number): Pt[] {
    let result = polygon.map((point) => [...point] as Pt);
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] ?? [0, 0];
        const b = polygon[(i + 1) % polygon.length] ?? [0, 0];
        result = shrinkEdge(result, a, b, r);
        if (result.length === 0) {
            return [];
        }
    }
    return result;
}

function polygonNodes(polygon: Pt[], prefix: string, state: EntityState): VisualEntity[] {
    return polygon.map((point, index) => ({
        id: `${prefix}-${index}`,
        type: "node",
        label: `${point[0].toFixed(1)},${point[1].toFixed(1)}`,
        value: [point[0], point[1]],
        state,
        x: point[0] * 50,
        y: -point[1] * 50,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function polygonEdges(polygon: Pt[], prefix: string, state: EntityState) {
    return polygon.map((_, index) => ({
        id: `${prefix}-e-${index}`,
        sourceId: `${prefix}-${index}`,
        targetId: `${prefix}-${(index + 1) % polygon.length}`,
        label: "",
        state,
        directed: false,
    }));
}

function centerNode(center: Pt, state: EntityState): VisualEntity {
    return {
        id: "center",
        type: "node",
        label: `(${center[0].toFixed(2)}, ${center[1].toFixed(2)})`,
        value: [center[0], center[1]],
        state,
        x: center[0] * 50,
        y: -center[1] * 50,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[] } | null) ?? {};
    const raw = task.polygon ?? DEFAULT_POLYGON;
    const signedArea = raw.reduce((sum, point, i) => {
        const next = raw[(i + 1) % raw.length] ?? [0, 0];
        return sum + point[0] * next[1] - next[0] * point[1];
    }, 0);
    // The offset math assumes counter-clockwise edges, so flip clockwise input.
    const polygon = signedArea < 0 ? [...raw].reverse() : raw;
    if (polygon.length < 3) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "Need at least three vertices – no polygon to inscribe a circle in.",
            codeLineNumber: 0,
            layout: "point",
            meta: { vertices: polygon.length },
        };
        return;
    }
    let lo = 0;
    let hi = 0;
    for (const point of polygon) {
        hi = Math.max(hi, Math.abs(point[0]), Math.abs(point[1]));
    }
    hi = Math.max(1, hi * 2);
    let bestCenter: Pt = centroid(polygon);
    let bestRadius = 0;
    let step = 0;

    const baseEntities = () => polygonNodes(polygon, "p", "idle");
    const baseEdges = () => polygonEdges(polygon, "p", "idle");

    yield {
        stepNumber: step,
        entities: baseEntities(),
        edges: baseEdges(),
        description: `Convex polygon with ${polygon.length} vertices.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: polygon.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: baseEntities(),
        edges: baseEdges(),
        description: `Start with lo = 0 and hi = ${hi.toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { lo, hi },
    };
    step += 1;

    for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
        yield {
            stepNumber: step,
            entities: baseEntities(),
            edges: baseEdges(),
            description: `Binary-search step ${iteration + 1} of ${ITERATIONS}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration },
        };
        step += 1;

        const mid = (lo + hi) / 2;
        yield {
            stepNumber: step,
            entities: baseEntities(),
            edges: baseEdges(),
            description: `Try radius ${mid.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { mid },
        };
        step += 1;

        const shrunk = shrink(polygon, mid);
        const feasible = shrunk.length >= 3 && area(shrunk) > 1e-9;
        const center = feasible ? centroid(shrunk) : centroid(polygon);

        yield {
            stepNumber: step,
            entities: [
                ...baseEntities(),
                ...polygonNodes(shrunk, "o", feasible ? "active" : "error"),
                ...(feasible ? [centerNode(center, "comparing")] : []),
            ],
            edges: [...baseEdges(), ...polygonEdges(shrunk, "o", feasible ? "active" : "error")],
            description: feasible
                ? `Offset polygon has ${shrunk.length} vertices and area ${area(shrunk).toFixed(3)}.`
                : `Offset polygon is empty: radius ${mid.toFixed(4)} is too large.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { mid, feasible, area: feasible ? area(shrunk) : 0 },
        };
        step += 1;

        if (feasible) {
            lo = mid;
            bestRadius = mid;
            bestCenter = center;
            yield {
                stepNumber: step,
                entities: [
                    ...baseEntities(),
                    ...polygonNodes(shrunk, "o", "path"),
                    centerNode(bestCenter, "sorted"),
                ],
                edges: [...baseEdges(), ...polygonEdges(shrunk, "o", "path")],
                description: `Feasible: raise lo to ${lo.toFixed(4)} and remember the center.`,
                codeLineNumber: 5,
                layout: "point",
                meta: { lo, hi, radius: bestRadius, center: [...bestCenter] },
            };
            step += 1;
        } else {
            hi = mid;
            yield {
                stepNumber: step,
                entities: baseEntities(),
                edges: baseEdges(),
                description: `Infeasible: lower hi to ${hi.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "point",
                meta: { lo, hi },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: [...baseEntities(), centerNode(bestCenter, "sorted")],
        edges: baseEdges(),
        description: `Largest inscribed radius ≈ ${bestRadius.toFixed(4)} at (${bestCenter[0].toFixed(3)}, ${bestCenter[1].toFixed(3)}).`,
        codeLineNumber: 6,
        layout: "point",
        meta: { radius: bestRadius, center: [...bestCenter] },
    };
}

const module: AlgorithmModule = {
    id: "largest-inscribed-circle-convex-polygon",
    name: "Largest Inscribed Circle (Convex Polygon)",
    category: "geometry",
    complexity: { time: "O(iterations · n)", space: "O(n)" },
    defaultInput: { polygon: DEFAULT_POLYGON },
    visualType: "graph",
    run,
    pseudocode: [
        "given a convex polygon P",
        "lo <- 0, hi <- a radius that is certainly too large",
        "repeat for a fixed number of steps:",
        "  mid <- (lo + hi) / 2",
        "  Q <- P shrunk inward by mid (intersect all offset half-planes)",
        "  if Q is nonempty: lo <- mid and remember a point of Q, else hi <- mid",
        "done: lo is the largest inscribed radius and the point is its center",
    ],
    education: {
        intuition:
            "A circle of radius r fits inside a convex polygon exactly when the polygon shrunk inward by r on every side is still nonempty. Shrinking is monotone in r, so binary search finds the largest feasible radius, and any point of the final shrunk polygon is a valid center.",
        invariants: [
            "Every radius below lo fits, and no radius above hi fits.",
            "The shrunk polygon is the intersection of one offset half-plane per edge.",
            "The remembered center lies at distance at least lo from every edge.",
        ],
        correctness:
            "For a point c inside a convex polygon, the largest circle centered at c has radius equal to its minimum distance to an edge. Requiring that distance to be at least r is exactly requiring c to lie in every edge offset inward by r, so the shrunk polygon is the set of valid centers. Its nonemptiness is monotone decreasing in r, which makes the binary search correct up to the chosen tolerance.",
        complexityRationale:
            "Each feasibility test clips a convex polygon against n half-planes, costing O(n). With a fixed number of binary-search steps the total is O(iterations * n), and the polygon and its offset use O(n) space.",
        uses: [
            "Robot clearance and safe placement inside a workspace",
            "Largest empty spot for a circular tool or camera",
            "Core primitive in medial-axis and offset computations",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 4",
            "Boyd and Vandenberghe, Convex Optimization, Section 4.3",
        ],
        workedExample:
            "For a square of side 4, every edge offset by 2 shrinks it to a single point, so the largest inscribed circle has radius 2 and is centered at the square's center. For a thinner shape the binary search stops when opposite offsets just meet.",
    },
};

export default module;
