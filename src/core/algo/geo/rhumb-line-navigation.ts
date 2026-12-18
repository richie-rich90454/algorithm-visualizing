/**
 * rhumb-line-navigation.ts – Constant-bearing (rhumb) path on a sphere
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rhumb line, or loxodrome, crosses every meridian at the same bearing. On a
 * Mercator chart it is a straight line, which is why sailors used it for
 * centuries: hold a compass course and you eventually arrive. Converting the
 * start and end latitudes to Mercator northings ψ = ln tan(π/4 + φ/2) turns the
 * problem into a straight segment, from which the distance
 *
 *   d = R · √(Δφ² + (q · Δλ)²),   q = Δφ / Δψ
 *
 * and the constant bearing atan2(Δλ, Δψ) follow directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples) – one inverse Mercator call per waypoint
 *   Space: O(samples) – the sampled polyline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The origin and destination are BLUE nodes.
 *   - The growing path is a chain of GREEN edges.
 *   - The waypoint being placed is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every segment has the same initial bearing.
 *   - Due east and due west paths are circles of latitude.
 *   - The longitude difference is wrapped into [−π, π] to take the short way.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type LatLon = [number, number];

const EARTH_RADIUS_KM = 6371.0088;
const SCALE = 3;
const SAMPLES = 16;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Mercator northing for a latitude in radians. */
function mercator(lat: number): number {
    return Math.log(Math.tan(Math.PI / 4 + lat / 2));
}

/** Inverse Mercator: latitude in radians from a northing. */
function inverseMercator(y: number): number {
    return 2 * Math.atan(Math.exp(y)) - Math.PI / 2;
}

/** Wrap an angle into [−π, π]. */
function wrap(angle: number): number {
    let value = angle;
    while (value > Math.PI) value -= 2 * Math.PI;
    while (value < -Math.PI) value += 2 * Math.PI;
    return value;
}

function pointNode(
    id: string,
    lat: number,
    lon: number,
    label: string,
    state: VisualEntity["state"],
): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [lat, lon],
        state,
        x: lon * SCALE,
        y: -lat * SCALE,
        width: 0,
        height: 0,
        metadata: { lat, lon },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: LatLon; end?: LatLon; radiusKm?: number } | null) ?? {};
    const start: LatLon = [task.start?.[0] ?? 40.71, task.start?.[1] ?? -74.0];
    const end: LatLon = [task.end?.[0] ?? 51.51, task.end?.[1] ?? -0.13];
    const radius =
        typeof task.radiusKm === "number" && task.radiusKm > 0 ? task.radiusKm : EARTH_RADIUS_KM;

    let step = 0;

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "unvisited"),
            pointNode("w-1", end[0], end[1], "B", "unvisited"),
        ],
        edges: [],
        description: `Rhumb line from (${start[0].toFixed(2)}, ${start[1].toFixed(2)}) to (${end[0].toFixed(2)}, ${end[1].toFixed(2)}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { startLat: start[0], startLon: start[1], endLat: end[0], endLon: end[1] },
    };
    step += 1;

    const phi1 = rad(start[0]);
    const phi2 = rad(end[0]);
    const lambda1 = rad(start[1]);
    const lambda2 = rad(end[1]);

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "visited"),
        ],
        edges: [],
        description: "Converted both endpoints to radians.",
        codeLineNumber: 1,
        layout: "point",
        meta: { phi1, phi2, lambda1, lambda2 },
    };
    step += 1;

    const dPhi = phi2 - phi1;
    const dLambda = wrap(lambda2 - lambda1);

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "comparing"),
        ],
        edges: [],
        description: `Wrapped the longitude difference to ${((dLambda * 180) / Math.PI).toFixed(3)}°.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { dPhi, dLambda },
    };
    step += 1;

    const psi1 = mercator(phi1);
    const psi2 = mercator(phi2);
    const dPsi = psi2 - psi1;

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "comparing"),
        ],
        edges: [],
        description: `Mercator northings: ψA = ${psi1.toFixed(4)}, ψB = ${psi2.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { psi1, psi2, dPsi },
    };
    step += 1;

    const q = Math.abs(dPsi) < 1e-12 ? Math.cos(phi1) : dPhi / dPsi;

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "comparing"),
        ],
        edges: [],
        description: `Stretch factor q = Δφ / Δψ = ${q.toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { q },
    };
    step += 1;

    const distance = radius * Math.sqrt(dPhi * dPhi + (q * dLambda) ** 2);

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "visited"),
        ],
        edges: [],
        description: `Rhumb distance = R · √(Δφ² + (qΔλ)²) = ${distance.toFixed(1)} km.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { distance },
    };
    step += 1;

    const bearing = ((Math.atan2(dLambda, dPsi) * 180) / Math.PI + 360) % 360;

    yield {
        stepNumber: step,
        entities: [
            pointNode("w-0", start[0], start[1], "A", "visited"),
            pointNode("w-1", end[0], end[1], "B", "visited"),
        ],
        edges: [],
        description: `Constant bearing = atan2(Δλ, Δψ) = ${bearing.toFixed(2)}°.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { bearing },
    };
    step += 1;

    const nodes: VisualEntity[] = [pointNode("w-0", start[0], start[1], "A", "sorted")];
    const edges: VisualEdge[] = [];

    for (let i = 1; i <= SAMPLES; i += 1) {
        const t = i / SAMPLES;
        const lat = (inverseMercator(psi1 + t * dPsi) * 180) / Math.PI;
        const lon = ((lambda1 + t * dLambda) * 180) / Math.PI;
        const isLast = i === SAMPLES;
        nodes.push(pointNode(`w-${i}`, lat, lon, isLast ? "B" : "", isLast ? "sorted" : "visited"));
        edges.push({
            id: `e-${i - 1}`,
            sourceId: `w-${i - 1}`,
            targetId: `w-${i}`,
            label: "",
            state: "path",
            directed: false,
        });

        yield {
            stepNumber: step,
            entities: nodes.map((node) => ({
                ...node,
                state: node.id === `w-${i}` && !isLast ? "comparing" : node.state,
            })),
            edges: edges.map((edge) => ({ ...edge })),
            description: `Waypoint ${i}: ${lat.toFixed(2)}°, ${lon.toFixed(2)}° along bearing ${bearing.toFixed(2)}°.`,
            codeLineNumber: 7,
            layout: "point",
            meta: { sample: i, lat, lon },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: "sorted" as const })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Done: ${distance.toFixed(1)} km on a constant bearing of ${bearing.toFixed(2)}°.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { distance, bearing, samples: SAMPLES },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A rhumb line is the path you get by holding a compass course: it meets every meridian at the same angle. Because Mercator stretches latitude by exactly the amount needed to make such paths straight, converting latitudes to Mercator northings reduces the problem to a line segment, and the bearing is simply its direction.",
        invariants: [
            "The bearing is the same at every point of the path.",
            "The path advances monotonically in Mercator northing between the endpoints.",
            "The longitude difference is always the shorter of the two directions.",
        ],
        correctness:
            "On the unit sphere the metric is ds² = dφ² + cos²φ dλ². A rhumb line has dλ/dψ constant, and since dψ = dφ / cos φ, substituting gives ds² = dφ² (1 + (Δλ/Δψ)²). Integrating over φ yields the stated distance, and the constant ratio Δλ/Δψ is exactly the tangent of the bearing measured from north.",
        complexityRationale:
            "The closed-form distance and bearing take constant time. Producing the polyline calls the inverse Mercator formula once per sample, so the cost is O(samples) time and space.",
        uses: [
            "Dead-reckoning and compass navigation at sea",
            "Drawing constant-bearing routes on Mercator charts",
            "Comparing rhumb and great-circle distances for flight planning",
        ],
        references: [
            "Bowditch, The American Practical Navigator, Chapter 2 (rhumb lines)",
            "Snyder, Map Projections: A Working Manual, USGS Professional Paper 1395",
        ],
        workedExample:
            "Sailing due east at 60° north for 10° of longitude: Δφ = 0, Δψ = 0, so q = cos 60° = 0.5. The distance is R · 0.5 · (10π/180) ≈ 556 km, exactly the radius of the 60° parallel times the swept angle.",
    },

    id: "rhumb-line-navigation",
    name: "Rhumb Line Navigation",
    category: "geometry",
    complexity: { time: "O(samples)", space: "O(samples)" },
    defaultInput: {
        start: [40.71, -74.0],
        end: [51.51, -0.13],
        radiusKm: EARTH_RADIUS_KM,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from the origin and destination coordinates",
        "convert latitude and longitude to radians",
        "wrap the longitude difference into [−π, π]",
        "compute the Mercator northing ψ = ln tan(π/4 + φ/2)",
        "set q = Δφ / Δψ, or cos φ1 when Δψ is zero",
        "distance = R · √(Δφ² + (q · Δλ)²)",
        "bearing = atan2(Δλ, Δψ)",
        "sample ψ linearly and invert to get each waypoint",
        "done: draw the constant-bearing rhumb line",
    ],
};

export default module;
