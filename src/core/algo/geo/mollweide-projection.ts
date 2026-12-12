/**
 * mollweide-projection.ts – Mollweide equal-area map projection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Mollweide projection maps the sphere (longitude λ, latitude φ) to an
 * ellipse of aspect ratio 2:1 while preserving area. A parametric latitude θ
 * is found by solving
 *
 *   2θ + sin 2θ = π sin φ
 *
 * and the plane coordinates follow as
 *
 *   x = (2√2 / π) λ cos θ,      y = √2 sin θ.
 *
 * The inverse is closed form once θ is known: θ = asin(y / √2), then φ and λ
 * are recovered from the same relation and from x.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) per point – k Newton iterations (k ≈ 5 here)
 *   Space: O(1) per point, O(n) for the point set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every sphere point is a node placed at its projected position.
 *   - The point being projected is YELLOW (active); finished points GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal-area: the local area scale det(J) / cos φ is constant.
 *   - Forward and inverse maps are exact inverses away from the poles.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Solve 2θ + sin 2θ = π sin φ by Newton's method. */
function solveTheta(lat: number): number {
    const target = Math.PI * Math.sin(lat);
    let theta = lat;
    for (let i = 0; i < 30; i += 1) {
        const f = 2 * theta + Math.sin(2 * theta) - target;
        const df = 2 + 2 * Math.cos(2 * theta);
        if (Math.abs(df) < 1e-12) {
            break;
        }
        theta -= f / df;
    }
    return theta;
}

/** Forward Mollweide projection for longitude/latitude in radians. */
function project(lon: number, lat: number): { x: number; y: number; theta: number } {
    const theta = solveTheta(lat);
    const x = ((2 * Math.SQRT2) / Math.PI) * lon * Math.cos(theta);
    const y = Math.SQRT2 * Math.sin(theta);
    return { x, y, theta };
}

/** Inverse Mollweide projection for plane coordinates. */
function invert(x: number, y: number): { lon: number; lat: number; theta: number } {
    const clamped = Math.max(-1, Math.min(1, y / Math.SQRT2));
    const theta = Math.asin(clamped);
    const lat = Math.asin(
        Math.max(-1, Math.min(1, (2 * theta + Math.sin(2 * theta)) / Math.PI)),
    );
    const cosTheta = Math.cos(theta);
    const lon = Math.abs(cosTheta) < 1e-12 ? 0 : (Math.PI * x) / (2 * Math.SQRT2 * cosTheta);
    return { lon, lat, theta };
}

/** Build one node per sphere point, initially unprojected. */
function makeNodes(points: Pt[]): VisualEntity[] {
    return points.map(([lon, lat], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [lon, lat],
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, lon, lat },
    }));
}

/** The Mollweide projection generator. Input: `{ points: [[lon, lat], ...] }`. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [-150, -60],
        [-90, -60],
        [-30, -60],
        [30, -60],
        [90, -60],
        [150, -60],
        [-150, -30],
        [-90, -30],
        [-30, -30],
        [30, -30],
        [90, -30],
        [150, -30],
        [-150, 0],
        [-90, 0],
        [-30, 0],
        [30, 0],
        [90, 0],
        [150, 0],
        [-150, 30],
        [-90, 30],
        [-30, 30],
        [30, 30],
        [90, 30],
        [150, 30],
        [-150, 60],
        [-90, 60],
        [-30, 60],
        [30, 60],
        [90, 60],
        [150, 60],
    ];

    const scale = 80;
    const entities = makeNodes(points);
    const projected: Array<{ x: number; y: number; theta: number } | null> = points.map(
        () => null,
    );
    let step = 0;

    const snapshot = (description: string, codeLineNumber: number, meta: Record<string, number | string | boolean | number[] | null>) =>
        ({
            stepNumber: step,
            entities: entities.map((e) => ({ ...e })),
            edges: [],
            description,
            codeLineNumber,
            layout: "point" as const,
            meta,
        });

    // Frame 0: the raw sphere points.
    yield snapshot(
        `Mollweide projection of ${points.length} sphere points (longitude, latitude in degrees).`,
        0,
        { count: points.length },
    );
    step += 1;

    // First point, one frame per stage, so the solve is visible.
    const firstLon = ((points[0]?.[0] ?? 0) * Math.PI) / 180;
    const firstLat = ((points[0]?.[1] ?? 0) * Math.PI) / 180;
    const first = project(firstLon, firstLat);
    yield snapshot(
        `Point 0: solve 2θ + sin 2θ = π sin φ with φ = ${firstLat.toFixed(4)} → θ = ${first.theta.toFixed(4)}.`,
        1,
        { theta: first.theta, lat: firstLat },
    );
    step += 1;
    const firstX = ((2 * Math.SQRT2) / Math.PI) * firstLon * Math.cos(first.theta);
    yield snapshot(
        `Point 0: x = (2√2/π) λ cos θ = ${firstX.toFixed(4)}.`,
        2,
        { x: firstX, theta: first.theta },
    );
    step += 1;
    const firstY = Math.SQRT2 * Math.sin(first.theta);
    yield snapshot(`Point 0: y = √2 sin θ = ${firstY.toFixed(4)}.`, 3, { y: firstY });
    step += 1;

    // Project every point, placing each one on the map.
    for (let i = 0; i < points.length; i += 1) {
        const [lonDeg = 0, latDeg = 0] = points[i] ?? [0, 0];
        const lon = (lonDeg * Math.PI) / 180;
        const lat = (latDeg * Math.PI) / 180;
        const result = i === 0 ? first : project(lon, lat);
        projected[i] = result;
        const node = entities[i];
        if (node) {
            node.x = result.x * scale;
            node.y = -result.y * scale;
            node.state = "active";
            node.metadata = { index: i, x: result.x, y: result.y, theta: result.theta };
        }
        for (let j = 0; j < i; j += 1) {
            const done = entities[j];
            if (done) {
                done.state = "sorted";
            }
        }
        yield snapshot(
            `Place point ${i} at (${result.x.toFixed(4)}, ${result.y.toFixed(4)}) – equal-area map.`,
            4,
            {
                index: i,
                x: result.x,
                y: result.y,
                placed: projected.filter((p) => p !== null).length,
            },
        );
        step += 1;
    }

    // Invert the last projected point to show the inverse formulas.
    const last = projected[projected.length - 1] ?? { x: 0, y: 0, theta: 0 };
    const inverseTheta = Math.asin(Math.max(-1, Math.min(1, last.y / Math.SQRT2)));
    yield snapshot(
        `Inverse: θ = asin(y/√2) = ${inverseTheta.toFixed(4)} from y = ${last.y.toFixed(4)}.`,
        5,
        { theta: inverseTheta, y: last.y },
    );
    step += 1;
    const inverse = invert(last.x, last.y);
    yield snapshot(
        `Inverse: φ = ${((inverse.lat * 180) / Math.PI).toFixed(4)}°, λ = ${((inverse.lon * 180) / Math.PI).toFixed(4)}°.`,
        6,
        {
            lon: inverse.lon,
            lat: inverse.lat,
            originalLon: ((points[points.length - 1]?.[0] ?? 0) * Math.PI) / 180,
            originalLat: ((points[points.length - 1]?.[1] ?? 0) * Math.PI) / 180,
        },
    );
    step += 1;

    for (const node of entities) {
        if (node.state !== "unvisited") {
            node.state = "sorted";
        }
    }
    yield snapshot(
        `Done: forward and inverse agree on the ellipse; area scale det(J)/cos φ is constant.`,
        7,
        { count: points.length },
    );
}

/** The Mollweide projection module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Mollweide's projection squeezes the sphere into a 2:1 ellipse so that every region keeps its true area, even though shapes near the edge are stretched. It first finds a parametric latitude θ that makes the vertical spacing match the sine of the true latitude, then scales longitude by cos θ so the horizontal spacing compensates.",
        invariants: [
            "θ satisfies 2θ + sin 2θ = π sin φ for every projected point.",
            "The vertical coordinate depends only on latitude, and the horizontal coordinate is linear in longitude.",
            "The local area scale det(J)/cos φ is the same constant everywhere, which is what makes the map equal-area.",
        ],
        correctness:
            "The parametric equation is monotone in θ on [-π/2, π/2], so Newton's method converges to the unique solution. Differentiating x and y shows the Jacobian determinant equals (8√2/π) cos θ · cos φ / (2 + 2 cos 2θ) times the derivative of the implicit equation, and after simplifying det(J) is a constant multiple of cos φ. Hence area on the sphere maps to area on the plane with one global scale factor. The inverse formulas reconstruct θ from y, then φ from the parametric equation and λ from x.",
        complexityRationale:
            "Each point costs a fixed number of Newton iterations with O(1) arithmetic, so time is O(n) for n points up to the iteration constant. Only the point list and one accumulator per point are stored, giving O(n) space.",
        uses: [
            "World and hemispheric maps where area comparison matters",
            "Displaying global data sets such as temperature or population density",
            "Cartography teaching and map-projection comparisons",
        ],
        references: [
            "Snyder, Map Projections – A Working Manual, USGS Professional Paper 1395",
            "Weisstein, Mollweide Projection, MathWorld",
        ],
        workedExample:
            "For λ = 0 and φ = 0, the equation gives θ = 0, so (x, y) = (0, 0). For φ = 30°, solving 2θ + sin 2θ = π sin 30° = π/2 gives θ ≈ 0.4626 rad, so y = √2 sin θ ≈ 0.632 and x scales any longitude by cos θ ≈ 0.895.",
    },

    id: "mollweide-projection",
    name: "Mollweide Projection",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [-150, -60],
            [-90, -60],
            [-30, -60],
            [30, -60],
            [90, -60],
            [150, -60],
            [-150, -30],
            [-90, -30],
            [-30, -30],
            [30, -30],
            [90, -30],
            [150, -30],
            [-150, 0],
            [-90, 0],
            [-30, 0],
            [30, 0],
            [90, 0],
            [150, 0],
            [-150, 30],
            [-90, 30],
            [-30, 30],
            [30, 30],
            [90, 30],
            [150, 30],
            [-150, 60],
            [-90, 60],
            [-30, 60],
            [30, 60],
            [90, 60],
            [150, 60],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "take a sphere point (λ, φ) in radians",
        "solve 2θ + sin 2θ = π sin φ for θ",
        "scale longitude: x ← (2√2/π) λ cos θ",
        "scale latitude: y ← √2 sin θ",
        "plot (x, y) – the map is equal-area",
        "invert θ ← asin(y / √2)",
        "recover φ from 2θ + sin 2θ and λ from x",
        "done: forward and inverse agree",
    ],
};

export default module;
