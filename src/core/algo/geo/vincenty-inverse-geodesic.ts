/**
 * vincenty-inverse-geodesic.ts – Vincenty's inverse formula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Vincenty's inverse formula computes the geodesic distance between two
 * latitude-longitude pairs on an ellipsoid such as WGS84. It maps both points
 * onto an auxiliary sphere, then iterates the longitude difference λ on that
 * sphere until it stops changing. A series expansion converts the spherical
 * arc into the ellipsoidal distance:
 *
 *   s = b · A · (σ − Δσ)
 *
 * The ellipsoid matters: over long distances the sphere-based haversine
 * answer differs by kilometers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) – a handful of iterations regardless of distance
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two endpoints are nodes, positioned by longitude and latitude.
 *   - The dashed geodesic edge shows the pair being measured.
 *   - The edge label updates with the current distance estimate.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distance is symmetric in the two points.
 *   - It is zero exactly when the points coincide.
 *   - It satisfies the triangle inequality.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** WGS84 semi-major axis in meters. */
const A = 6378137;
/** WGS84 flattening. */
const F = 1 / 298.257223563;
/** WGS84 semi-minor axis. */
const B = (1 - F) * A;

interface GeodesicResult {
    distance: number;
    iterations: number;
    converged: boolean;
    alpha1: number;
    alpha2: number;
    sigma: number;
}

/**
 * Vincenty's inverse formula between two latitude-longitude pairs in degrees.
 *
 * @param lat1 First latitude in degrees.
 * @param lon1 First longitude in degrees.
 * @param lat2 Second latitude in degrees.
 * @param lon2 Second longitude in degrees.
 * @param onStep Optional callback for frame emission.
 * @returns The geodesic distance and diagnostic values.
 */
function inverse(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
    onStep?: (stage: "aux" | "start" | "sigma" | "lambda" | "check", info: Record<string, number>) => void,
): GeodesicResult {
    const toRad = Math.PI / 180;
    const phi1 = lat1 * toRad;
    const phi2 = lat2 * toRad;
    let L = (lon2 - lon1) * toRad;
    L = ((L + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

    const U1 = Math.atan((1 - F) * Math.tan(phi1));
    const U2 = Math.atan((1 - F) * Math.tan(phi2));
    const sinU1 = Math.sin(U1);
    const cosU1 = Math.cos(U1);
    const sinU2 = Math.sin(U2);
    const cosU2 = Math.cos(U2);
    onStep?.("aux", { U1, U2 });

    let lambda = L;
    let sinSigma = 0;
    let cosSigma = 1;
    let sigma = 0;
    let sinAlpha = 0;
    let cos2Alpha = 1;
    let cos2SigmaM = 0;
    let iterations = 0;
    let converged = false;
    const limit = 100;

    for (iterations = 1; iterations <= limit; iterations += 1) {
        const sinLambda = Math.sin(lambda);
        const cosLambda = Math.cos(lambda);
        onStep?.("start", { lambda, sinLambda, cosLambda });

        sinSigma = Math.hypot(
            cosU2 * sinLambda,
            cosU1 * sinU2 - sinU1 * cosU2 * cosLambda,
        );
        if (sinSigma === 0) {
            converged = true;
            break;
        }
        cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
        sigma = Math.atan2(sinSigma, cosSigma);
        sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
        cos2Alpha = 1 - sinAlpha * sinAlpha;
        cos2SigmaM = cos2Alpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cos2Alpha : 0;
        onStep?.("sigma", { sigma, sinAlpha, cos2Alpha });

        const C = (F / 16) * cos2Alpha * (4 + F * (4 - 3 * cos2Alpha));
        const lambdaPrev = lambda;
        lambda =
            L +
            (1 - C) *
                F *
                sinAlpha *
                (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));

        const change = Math.abs(lambda - lambdaPrev);
        onStep?.("lambda", { lambda, change });
        onStep?.("check", { change, tolerance: 1e-12 });
        if (change <= 1e-12) {
            converged = true;
            break;
        }
    }

    const cos2SigmaM2 = cos2SigmaM * cos2SigmaM;
    const sinSigma2 = sinSigma * sinSigma;
    const u2 = (cos2Alpha * (A * A - B * B)) / (B * B);
    const bigA = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
    const bigB = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
    const deltaSigma =
        bigB *
        sinSigma *
        (cos2SigmaM +
            (bigB / 4) *
                (cosSigma * (-1 + 2 * cos2SigmaM2) -
                    (bigB / 6) * cos2SigmaM * (-3 + 4 * sinSigma2) * (-3 + 4 * cos2SigmaM2)));

    const distance = Math.max(0, B * bigA * (sigma - deltaSigma));
    const alpha1 = Math.atan2(cosU2 * Math.sin(lambda), cosU1 * sinU2 - sinU1 * cosU2 * Math.cos(lambda));
    const alpha2 = Math.atan2(cosU1 * Math.sin(lambda), -sinU1 * cosU2 + cosU1 * sinU2 * Math.cos(lambda));

    return { distance, iterations: Math.min(iterations, limit), converged, alpha1, alpha2, sigma };
}

/**
 * The Vincenty inverse generator.
 *
 * @param input `{ lat1, lon1, lat2, lon2 }` in degrees.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { lat1?: number; lon1?: number; lat2?: number; lon2?: number } | null) ?? {};
    const lat1 = Number.isFinite(task.lat1) ? Number(task.lat1) : 37.7749;
    const lon1 = Number.isFinite(task.lon1) ? Number(task.lon1) : -122.4194;
    const lat2 = Number.isFinite(task.lat2) ? Number(task.lat2) : 34.0522;
    const lon2 = Number.isFinite(task.lon2) ? Number(task.lon2) : -118.2437;

    const scale = 20;
    const points: Pt[] = [
        [lon1, lat1],
        [lon2, lat2],
    ];
    let step = 0;
    let distance = 0;

    const nodes = (states: [string, string]): VisualEntity[] =>
        points.map(([lon, lat], index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
            value: [lon, lat],
            state: states[index] as VisualEntity["state"],
            x: (lon + 180) * scale,
            y: (90 - lat) * scale,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const edge = (): VisualEdge => ({
        id: "geodesic",
        sourceId: "p-0",
        targetId: "p-1",
        label: distance > 0 ? `${(distance / 1000).toFixed(1)} km` : "",
        state: distance > 0 ? "path" : "idle",
        directed: false,
    });

    const frame = (
        line: number,
        description: string,
        states: [string, string],
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(states),
        edges: [edge()],
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield frame(0, "Start from the two latitude-longitude pairs.", ["active", "active"], {
        lat1,
        lon1,
        lat2,
        lon2,
    });
    step += 1;

    const pending: Array<[number, string, [string, string], Record<string, number>]> = [];
    const result = inverse(lat1, lon1, lat2, lon2, (stage, info) => {
        if (stage === "aux") {
            // Emitted below after the generator advances; recorded via closure.
            pending.push([1, "Reduce latitudes to the auxiliary sphere.", ["active", "active"], {
                U1: info["U1"] ?? 0,
                U2: info["U2"] ?? 0,
            }]);
        } else if (stage === "start") {
            pending.push([2, "Iterate the auxiliary longitude λ.", ["comparing", "comparing"], {
                lambda: info["lambda"] ?? 0,
            }]);
        } else if (stage === "sigma") {
            pending.push([3, "Compute the central angle σ and azimuth α.", ["comparing", "comparing"], {
                sigma: info["sigma"] ?? 0,
                sinAlpha: info["sinAlpha"] ?? 0,
            }]);
        } else if (stage === "lambda") {
            pending.push([4, "Update λ from the series expansion.", ["comparing", "comparing"], {
                lambda: info["lambda"] ?? 0,
                change: info["change"] ?? 0,
            }]);
        } else {
            pending.push([5, "Stop when λ stops changing.", ["highlight", "highlight"], {
                change: info["change"] ?? 0,
                tolerance: info["tolerance"] ?? 0,
            }]);
        }
    });

    // The callback runs synchronously inside inverse, so replay its stages.
    for (const [line, description, states, meta] of pending) {
        yield frame(line as number, description as string, states as [string, string], meta);
        step += 1;
    }

    distance = result.distance;
    yield frame(6, `Done: geodesic distance ${(distance / 1000).toFixed(3)} km.`, ["sorted", "sorted"], {
        distance,
        iterations: result.iterations,
        converged: result.converged,
    });
}

/** The Vincenty inverse module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat the ellipsoid as a slightly squashed sphere. Map both points onto an auxiliary sphere, guess the longitude difference on that sphere, and correct the guess with a series that accounts for the flattening. A few iterations settle the value, and one more series turns the spherical arc into meters.",
        invariants: [
            "The auxiliary latitudes U depend only on the true latitudes and the flattening.",
            "Each λ update only moves λ toward a fixed point of the correction formula.",
            "The final distance is zero exactly when the points coincide.",
        ],
        correctness:
            "On the auxiliary sphere the geodesic is a great circle with arc σ and azimuth α. Clairaut's relation on the ellipsoid is mirrored by the constant sin α on the auxiliary sphere, and Vincenty's series is the exact-to-truncation relation between the auxiliary longitude λ and the ellipsoid longitude difference L. Once λ is a fixed point, the arc-to-distance series evaluates the ellipsoidal integral along that geodesic, so the result is the true geodesic length up to the series truncation.",
        complexityRationale:
            "Each iteration evaluates a constant number of trigonometric functions, and convergence is typically reached in three to five steps, so time is O(1). Only a fixed set of scalars is stored, so space is O(1).",
        uses: [
            "Measuring great distances for aviation and shipping",
            "Geofencing and proximity queries on map data",
            "Verifying GPS distances against survey measurements",
        ],
        references: [
            "Vincenty, Direct and Inverse Solutions of Geodesics on the Ellipsoid with Application of Nested Equations, Survey Review 23 (1975)",
            "Karney, Algorithms for Geodesics, Journal of Geodesy 87 (2013)",
            "NIMA, Department of Defense World Geodetic System 1984 (TR8350.2)",
        ],
        workedExample:
            "San Francisco (37.7749, -122.4194) to Los Angeles (34.0522, -118.2437) is about 559 km along the ellipsoid. The auxiliary-sphere iteration converges in a few steps, and the label shows the distance in kilometers.",
    },

    id: "vincenty-inverse-geodesic",
    name: "Vincenty Inverse Geodesic",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { lat1: 37.7749, lon1: -122.4194, lat2: 34.0522, lon2: -118.2437 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the two latitude-longitude pairs",
        "reduce latitudes to the auxiliary sphere",
        "iterate the longitude correction λ",
        "compute the central angle σ and azimuth α",
        "update λ from the series expansion",
        "stop when λ stops changing",
        "done: geodesic distance s = b · A · (σ − Δσ)",
    ],
};

export default module;
