/**
 * curve-shortening-flow.ts - Curve Shortening Flow
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Curve shortening flow moves every point of a closed curve along its inward
 * normal at a speed equal to its curvature. For an arc-length parameterized
 * curve the position Laplacian equals curvature times the normal:
 *
 *   dX/dt = k * n = X''(s)
 *
 * so one explicit step on a polygon is
 *
 *   p_i <- p_i + rate * (p_{i-1} - 2 p_i + p_{i+1})
 *
 * with indices taken cyclically. The flow is the geometric heat equation: it
 * removes high-curvature detail first, keeps a convex curve convex, and shrinks
 * the enclosed area. A small rate keeps the explicit scheme stable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * n) - one pass over the vertices per step
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex with the largest curvature is YELLOW (comparing).
 *   - The evolving polygon is GREEN (sorted).
 *   - Edges are drawn between consecutive vertices.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A circle stays a circle and its radius shrinks linearly in time.
 *   - Convexity is preserved for a convex starting curve.
 *   - Enclosed area decreases monotonically.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function makeCurve(points: Point[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: states.get(index) ?? "sorted",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function makeEdges(count: number): VisualEdge[] {
    return Array.from({ length: count }, (_, index) => ({
        id: `e-${index}`,
        sourceId: `p-${index}`,
        targetId: `p-${(index + 1) % count}`,
        label: "",
        state: "path" as const,
        directed: false,
    }));
}

function area(points: Point[]): number {
    let sum = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (a && b) sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; steps?: number; rate?: number } | null) ?? {};
    const initial: Point[] = task.points ?? [
        [0, 0],
        [4, 0],
        [5, 2],
        [3, 4],
        [1, 3],
    ];
    const steps = Math.max(1, Math.min(30, Math.floor(task.steps ?? 10)));
    const rate = Math.max(0.01, Math.min(0.4, task.rate ?? 0.2));
    let points: Point[] = initial.map(([x, y]) => [x, y]);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCurve(points),
        edges: makeEdges(points.length),
        description: `Start from a closed polygon with ${points.length} vertices and area ${area(points).toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { points: points.map((p) => [...p]), area: area(points) },
    };
    step += 1;

    for (let iteration = 1; iteration <= steps; iteration += 1) {
        yield {
            stepNumber: step,
            entities: makeCurve(points),
            edges: makeEdges(points.length),
            description: `Iteration ${iteration}: apply one explicit step of curvature flow.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration, points: points.map((p) => [...p]) },
        };
        step += 1;

        const laplacian = points.map((point, index) => {
            const prev = points[(index - 1 + points.length) % points.length] ?? point;
            const next = points[(index + 1) % points.length] ?? point;
            return [
                prev[0] - 2 * point[0] + next[0],
                prev[1] - 2 * point[1] + next[1],
            ] as Point;
        });
        let sharpest = 0;
        for (let i = 1; i < laplacian.length; i += 1) {
            const a = laplacian[i];
            const b = laplacian[sharpest];
            if (a && b && Math.hypot(a[0], a[1]) > Math.hypot(b[0], b[1])) sharpest = i;
        }

        yield {
            stepNumber: step,
            entities: makeCurve(points, new Map<number, EntityState>([[sharpest, "comparing"]])),
            edges: makeEdges(points.length),
            description: `Vertex ${sharpest} has the largest discrete curvature this round.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                iteration,
                sharpest,
                laplacian: laplacian.map((p) => p.map((v) => Number(v.toFixed(3)))),
            },
        };
        step += 1;

        if (iteration === 1) {
            yield {
                stepNumber: step,
                entities: makeCurve(points),
                edges: makeEdges(points.length),
                description:
                    "The neighbor difference is the discrete Laplacian: it points inward along the normal with magnitude set by curvature.",
                codeLineNumber: 3,
                layout: "point",
                meta: { iteration },
            };
            step += 1;
        }

        points = points.map((point, index) => {
            const lap = laplacian[index] ?? [0, 0];
            return [point[0] + rate * lap[0], point[1] + rate * lap[1]] as Point;
        });

        yield {
            stepNumber: step,
            entities: makeCurve(points),
            edges: makeEdges(points.length),
            description: `Move every vertex by ${rate} times its Laplacian; area is now ${area(points).toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { iteration, points: points.map((p) => [...p]), area: area(points) },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCurve(points),
        edges: makeEdges(points.length),
        description: `Flow finished after ${steps} steps; final area ${area(points).toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { points: points.map((p) => [...p]), area: area(points) },
    };
}

const module: AlgorithmModule = {
    id: "curve-shortening-flow",
    name: "Curve Shortening Flow",
    category: "geometry",
    complexity: { time: "O(steps\u00b7n)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [5, 2],
            [3, 4],
            [1, 3],
        ],
        steps: 10,
        rate: 0.2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the closed polygon and a step size",
        "repeat for a fixed number of iterations",
        "for each vertex take the difference of its two neighbors",
        "this discrete Laplacian points along the inward normal with magnitude proportional to curvature",
        "move the vertex by step size times that vector",
        "done: the curve has shortened and become rounder while convexity is preserved",
    ],
    education: {
        intuition:
            "Curve shortening flow moves each point of a curve inward at a speed equal to how sharply the curve bends there. Sharp corners move fast and gentle arcs move slowly, so the shape smooths itself out, like a hot wire cooling. On a polygon the bending is measured by how far a vertex sits from the midpoint of its neighbors, which is exactly the discrete Laplacian.",
        invariants: [
            "A convex polygon remains convex under a small enough explicit step.",
            "The enclosed area never increases.",
            "A regular polygon stays regular: symmetry is preserved by the update.",
        ],
        correctness:
            "The update is the forward Euler discretization of the geometric heat equation dX/dt = X''(s). The discrete Laplacian of a polygon vertex equals the sum of the two edge vectors and points toward the interior for a convex vertex, with magnitude proportional to the turning angle. Because the scheme is a convex combination of each vertex and its neighbors when the rate is below one half, it preserves convexity and contracts the curve. The radius of a circle decreases at a constant rate, matching the exact solution of the flow.",
        complexityRationale:
            "Each iteration touches every vertex once to build the Laplacian and once to apply it, so a step costs O(n) and all steps cost O(steps n). The polygon and one Laplacian array use O(n) space.",
        uses: [
            "Shape smoothing and denoising of digital curves",
            "Computing the affine-geometric skeleton of a shape",
            "A first example of geometric diffusion in graphics and vision",
        ],
        references: [
            "Gage and Hamilton, The Heat Equation Shrinking Convex Plane Curves, Journal of Differential Geometry, 1986",
            "Grayson, The Heat Equation Shrinks Embedded Plane Curves to Round Points, Journal of Differential Geometry, 1987",
        ],
        workedExample:
            "A regular hexagon of radius 3 has Laplacian -p at every vertex, so one step with rate 0.2 scales it to radius 2.4. Repeating keeps it a regular hexagon while the radius decays geometrically, and the enclosed area falls with the square of the radius.",
    },
};

export default module;
