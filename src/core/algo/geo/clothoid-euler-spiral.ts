/**
 * clothoid-euler-spiral.ts – Euler spiral (clothoid) with linear curvature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A clothoid is the curve whose curvature grows linearly with arc length:
 * κ(s) = κ0 + c·s. Integrating once gives the heading
 * θ(s) = θ0 + κ0·s + c·s²/2, and integrating (cos θ, sin θ) gives the position.
 * Because the curvature changes gradually, a clothoid joins a straight road
 * to a circular curve without a jump in steering angle, which is why railway
 * and highway alignments use it as a transition curve.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples · integrationSteps) – Simpson quadrature per sample
 *   Space: O(samples) – the plotted polyline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each sampled point is a node, and the segments between them are edges.
 *   - The newest point is YELLOW (comparing); earlier points are GREEN.
 *   - The node label shows the heading in degrees.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The heading is the exact integral of the linear curvature.
 *   - With c = 0 the curve is a circle of radius 1/κ0 (or a line if κ0 = 0).
 *   - The curve is symmetric about the inflection point when κ0 = 0.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const SCALE = 40;
const SAMPLES = 12;
const SIMPSON_INTERVALS = 64;

/** Heading at arc length s for the given initial conditions. */
function headingAt(s: number, k0: number, c: number, theta0: number): number {
    return theta0 + k0 * s + 0.5 * c * s * s;
}

/** Simpson integration of (cos θ, sin θ) from 0 to s. */
function positionAt(s: number, k0: number, c: number, theta0: number): [number, number] {
    const n = SIMPSON_INTERVALS;
    const h = s / n;
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i <= n; i += 1) {
        const theta = headingAt(i * h, k0, c, theta0);
        const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
        sumX += weight * Math.cos(theta);
        sumY += weight * Math.sin(theta);
    }
    return [(sumX * h) / 3, (sumY * h) / 3];
}

function pointNode(id: string, x: number, y: number, theta: number, state: VisualEntity["state"]): VisualEntity {
    return {
        id,
        type: "node",
        label: `${Math.round((theta * 180) / Math.PI)}°`,
        value: [x, y],
        state,
        x: x * SCALE,
        y: -y * SCALE,
        width: 0,
        height: 0,
        metadata: { x, y, theta },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { curvature0?: number; curvatureRate?: number; arcLength?: number } | null) ?? {};
    const k0 = typeof task.curvature0 === "number" ? task.curvature0 : 0;
    const c = typeof task.curvatureRate === "number" ? task.curvatureRate : 0.15;
    const totalLength = typeof task.arcLength === "number" && task.arcLength > 0 ? task.arcLength : 8;
    const theta0 = 0;

    let step = 0;
    const nodes: VisualEntity[] = [pointNode("s-0", 0, 0, theta0, "sorted")];
    const edges: VisualEdge[] = [];

    const snapshot = () => ({
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
    });

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Start at the origin with heading ${theta0} rad and curvature ${k0}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { k0, theta0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Curvature rate c = ${c}, total arc length L = ${totalLength}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { c, totalLength },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Sample the arc length in ${SAMPLES} equal steps.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { samples: SAMPLES },
    };
    step += 1;

    let last = { s: 0, kappa: k0, theta: theta0, x: 0, y: 0 };

    for (let i = 1; i <= SAMPLES; i += 1) {
        const s = (i / SAMPLES) * totalLength;
        const kappa = k0 + c * s;

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `At s = ${s.toFixed(3)}: curvature κ = ${kappa.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { s, kappa },
        };
        step += 1;

        const theta = headingAt(s, k0, c, theta0);

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Heading θ = ${theta.toFixed(4)} rad (${((theta * 180) / Math.PI).toFixed(1)}°).`,
            codeLineNumber: 4,
            layout: "point",
            meta: { s, theta },
        };
        step += 1;

        const [x, y] = positionAt(s, k0, c, theta0);

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Simpson integration gives x = ${x.toFixed(4)}, y = ${y.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { s, x, y },
        };
        step += 1;

        nodes.forEach((node) => {
            node.state = "sorted";
        });
        nodes.push(pointNode(`s-${i}`, x, y, theta, "comparing"));
        edges.push({
            id: `e-${i}`,
            sourceId: `s-${i - 1}`,
            targetId: `s-${i}`,
            label: "",
            state: "path",
            directed: false,
        });
        last = { s, kappa, theta, x, y };

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Appended point ${i} at (${x.toFixed(3)}, ${y.toFixed(3)}).`,
            codeLineNumber: 6,
            layout: "point",
            meta: { s, x, y, theta },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Done: the spiral ends at (${last.x.toFixed(3)}, ${last.y.toFixed(3)}) with heading ${last.theta.toFixed(3)} rad.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { x: last.x, y: last.y, theta: last.theta, kappa: last.kappa },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of driving a car while slowly turning the wheel at a steady rate. The path's curvature, the reciprocal of its turning radius, grows in proportion to the distance driven. Integrating the curvature once gives the direction you face, and integrating the direction gives where you are. The result is the smooth transition curve engineers use between a straight road and a circular bend.",
        invariants: [
            "The curvature at arc length s is exactly κ0 + c·s.",
            "The heading is the area under the curvature curve up to s.",
            "The tangent direction is continuous even where the curvature starts changing.",
        ],
        correctness:
            "By definition dθ/ds = κ(s) = κ0 + c·s, so θ(s) = θ0 + κ0·s + c·s²/2 by direct integration. The position is the integral of the unit tangent (cos θ, sin θ), which Simpson's rule evaluates to the stated accuracy because the integrand is smooth. Each new point is therefore placed exactly on the curve defined by the linear-curvature law.",
        complexityRationale:
            "Each of the O(samples) points needs one Simpson quadrature with a fixed number of intervals, so the time is O(samples · integrationSteps). The polyline stores one node per sample, giving O(samples) space.",
        uses: [
            "Railway and highway transition curves between straight and circular sections",
            "Robot and vehicle trajectory smoothing with bounded steering rate",
            "Computer-aided design of fair curves and font outlines",
        ],
        references: [
            "Bertam, Notes on the Euler Spiral, Journal of Mathematics and Physics (1940)",
            "Levien, The Euler Spiral: A Mathematical History, UC Berkeley EECS Report (2008)",
        ],
        workedExample:
            "With κ0 = 0, c = 0.15, and L = 8, the heading at s = 4 is 0.15 · 16 / 2 = 1.2 rad. At s = 8 it is 4.8 rad, so the tangent has turned almost 3/4 of a full circle while the curvature rose smoothly from 0 to 1.2.",
    },

    id: "clothoid-euler-spiral",
    name: "Clothoid (Euler Spiral)",
    category: "geometry",
    complexity: { time: "O(samples · integrationSteps)", space: "O(samples)" },
    defaultInput: { curvature0: 0, curvatureRate: 0.15, arcLength: 8 },
    visualType: "point",
    run,
    pseudocode: [
        "start at the origin with heading θ0 and curvature κ0",
        "choose the curvature rate c and the total arc length L",
        "for each sample arc length s from 0 to L:",
        "curvature κ ← κ0 + c · s",
        "heading θ ← θ0 + κ0 · s + c · s² / 2",
        "integrate cos θ and sin θ to get x and y",
        "append the point (x, y) to the curve",
        "done: the Euler spiral turns faster as s grows",
    ],
};

export default module;
