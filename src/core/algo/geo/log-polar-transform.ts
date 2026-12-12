/**
 * log-polar-transform.ts – Log-polar coordinate transform
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The log-polar transform re-parameterizes the plane by radius and angle:
 *
 *   r = √(x² + y²),   θ = atan2(y, x),   ξ = ln r.
 *
 * A point (x, y) maps to (ξ, θ). Circles centered at the origin become
 * vertical lines of constant ξ, and rays through the origin become horizontal
 * lines of constant θ. Because ξ is logarithmic, equal steps in ξ correspond
 * to equal scale factors rather than equal distances, which is why the
 * transform is popular for foveated vision and scale-invariant matching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each input point is a node placed at (ξ, θ) in the transformed plane.
 *   - The point being transformed is YELLOW (active); finished points GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Inverse: x = e^ξ cos θ, y = e^ξ sin θ.
 *   - Multiplying the input by s shifts ξ by ln s and leaves θ unchanged.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** The log-polar generator. Input: `{ points }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const defaultPoints: Pt[] = [];
    for (const radius of [1, 2, 4]) {
        for (let k = 0; k < 8; k += 1) {
            const angle = (2 * Math.PI * k) / 8;
            defaultPoints.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
        }
    }
    const points: Pt[] = task.points ?? defaultPoints;
    const xScale = 80;
    const yScale = 40;

    const entities: VisualEntity[] = points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node",
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));

    let step = 0;
    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | number[] | string>,
    ) => ({
        stepNumber: step,
        entities: entities.map((entity) => ({ ...entity })),
        edges: [],
        description,
        codeLineNumber,
        layout: "point" as const,
        meta,
    });

    yield snapshot(
        `Log-polar transform of ${points.length} Cartesian points; ξ = ln r.`,
        0,
        { count: points.length },
    );
    step += 1;

    const transformed: Array<[number, number]> = [];
    for (let i = 0; i < points.length; i += 1) {
        const [x, y] = points[i] ?? [0, 0];
        const r = Math.hypot(x, y);
        const theta = Math.atan2(y, x);
        const xi = r > 0 ? Math.log(r) : 0;
        transformed.push([xi, theta]);

        const node = entities[i];
        if (node) node.state = "active";
        for (let j = 0; j < i; j += 1) {
            const done = entities[j];
            if (done) done.state = "sorted";
        }
        yield snapshot(`Point ${i}: r = √(x² + y²) = ${r.toFixed(5)}.`, 1, {
            index: i,
            r,
        });
        step += 1;
        yield snapshot(`Point ${i}: θ = atan2(y, x) = ${theta.toFixed(5)}.`, 2, {
            index: i,
            theta,
        });
        step += 1;
        yield snapshot(`Point ${i}: ξ = ln r = ${xi.toFixed(5)}.`, 3, {
            index: i,
            xi,
        });
        step += 1;
        if (node) {
            node.x = xi * xScale;
            node.y = -theta * yScale;
            node.metadata = { index: i, x, y, r, theta, xi };
        }
        yield snapshot(`Place point ${i} at (ξ, θ) = (${xi.toFixed(5)}, ${theta.toFixed(5)}).`, 4, {
            index: i,
            xi,
            theta,
        });
        step += 1;
    }

    yield snapshot(
        `Done: equal radii share ξ (vertical lines) and equal angles share θ (horizontal lines).`,
        5,
        { transformed: transformed.flat() },
    );
}

/** The log-polar transform module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of measuring a point by horizontal and vertical distance, measure how far it is from the origin and in what direction. Taking the logarithm of the distance compresses far-away regions and expands nearby ones, so a circle around the origin turns into a straight vertical line and a ray turns into a horizontal line.",
        invariants: [
            "ξ = ln r, so the inverse radius is e^ξ.",
            "θ = atan2(y, x) is unchanged by positive scaling of the point.",
            "Points on one circle share ξ; points on one ray share θ.",
        ],
        correctness:
            "By definition r² = x² + y² and tan θ = y/x, so (r, θ) are the standard polar coordinates and (ξ, θ) is their logarithmic radial re-parameterization. Exponentiating gives x = e^ξ cos θ and y = e^ξ sin θ, which proves the inverse. Scaling (x, y) by s > 0 gives r' = s r and θ' = θ, hence ξ' = ξ + ln s, proving the scale-shift property.",
        complexityRationale:
            "Each point needs one hypot, one atan2, and one log, all O(1), so the transform is O(n). Storing the transformed point list is O(n).",
        uses: [
            "Foveated and retina-inspired image sensors",
            "Rotation- and scale-invariant template matching",
            "Optical-flow estimation in log-polar coordinates",
        ],
        references: [
            "Traver and Bernardino, A review of log-polar imaging for visual perception, 2010",
            "Weisstein, Polar Coordinates, MathWorld",
        ],
        workedExample:
            "The point (3, 4) has r = 5 and θ = atan2(4, 3) ≈ 0.9273 rad, so ξ = ln 5 ≈ 1.6094. Doubling it to (6, 8) gives ξ ≈ 2.3026 = 1.6094 + ln 2 and the same θ.",
    },

    id: "log-polar-transform",
    name: "Log-Polar Transform",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: (() => {
            const out: Pt[] = [];
            for (const radius of [1, 2, 4]) {
                for (let k = 0; k < 8; k += 1) {
                    const angle = (2 * Math.PI * k) / 8;
                    out.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
                }
            }
            return out;
        })(),
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with Cartesian points (x, y)",
        "radius r ← √(x² + y²)",
        "angle θ ← atan2(y, x)",
        "radial coordinate ξ ← ln r",
        "place the point at (ξ, θ) in log-polar space",
        "done: circles become lines of constant ξ, rays lines of constant θ",
    ],
};

export default module;
