/**
 * great-circle-distance-haversine.ts - Great-Circle Distance (Haversine)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The shortest path between two points on a sphere lies on a great circle.
 * Given latitudes and longitudes in degrees, the haversine formula computes
 * the central angle between them without the precision loss of the spherical
 * law of cosines for small distances:
 *
 *   dlat = lat2 - lat1,  dlon = lon2 - lon1
 *   a = sin²(dlat/2) + cos(lat1)·cos(lat2)·sin²(dlon/2)
 *   c = 2·atan2(√a, √(1-a))
 *   distance = radius · c
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two locations are nodes on an equirectangular map.
 *   - The destination is YELLOW (comparing) while its coordinates are read.
 *   - The final great-circle link is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The distance is symmetric in the two points.
 *   - It is zero when the points coincide and at most π·radius.
 *   - The haversine form stays accurate for small angular separations.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * Draw a latitude/longitude pair on a simple equirectangular map.
 *
 * @param lat Latitude in degrees.
 * @param lon Longitude in degrees.
 * @returns Logical x and y coordinates.
 */
function project(lat: number, lon: number): [number, number] {
    return [lon * 4 + 260, -lat * 4 + 140];
}

/**
 * Build one location node.
 *
 * @param id Stable entity id.
 * @param lat Latitude in degrees.
 * @param lon Longitude in degrees.
 * @param state Visual state.
 * @param label Short label.
 * @returns Node entity.
 */
function node(
    id: string,
    lat: number,
    lon: number,
    state: EntityState,
    label: string,
): VisualEntity {
    const [x, y] = project(lat, lon);
    return {
        id,
        type: "node" as const,
        label,
        value: [lat, lon],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { lat, lon },
    };
}

/**
 * The great-circle distance generator.
 *
 * @param input `{ from, to, radius }` with degrees and an optional radius.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { from?: Pt; to?: Pt; radius?: number } | null) ?? {};
    const from: Pt = [task.from?.[0] ?? 40.7128, task.from?.[1] ?? -74.006];
    const to: Pt = [task.to?.[0] ?? 51.5074, task.to?.[1] ?? -0.1278];
    const radius = typeof task.radius === "number" ? task.radius : 6371;
    const toRad = (degrees: number): number => (degrees * Math.PI) / 180;
    let step = 0;

    const nodes = (): VisualEntity[] => [
        node("p-from", from[0], from[1], "highlight", "from"),
        node("p-to", to[0], to[1], "comparing", "to"),
    ];

    yield {
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description: `Great-circle distance from (${from[0]}, ${from[1]}) to (${to[0]}, ${to[1]}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { radius },
    };

    const lat1 = toRad(from[0]);
    const lon1 = toRad(from[1]);
    const lat2 = toRad(to[0]);
    const lon2 = toRad(to[1]);
    const dlat = lat2 - lat1;
    const dlon = lon2 - lon1;

    yield {
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description: `dlat = ${dlat.toFixed(5)} rad, dlon = ${dlon.toFixed(5)} rad.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { dlat, dlon },
    };

    const sinLat = Math.sin(dlat / 2);
    const sinLon = Math.sin(dlon / 2);
    const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;

    yield {
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description: `a = sin²(dlat/2) + cos(lat1)·cos(lat2)·sin²(dlon/2) = ${a.toFixed(6)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { a },
    };

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

    yield {
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description: `Central angle c = 2·atan2(√a, √(1-a)) = ${c.toFixed(6)} rad.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { c, degrees: (c * 180) / Math.PI },
    };

    const distance = radius * c;

    yield {
        stepNumber: step++,
        entities: nodes(),
        edges: [],
        description: `Distance = radius · c = ${distance.toFixed(3)} on a sphere of radius ${radius}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { distance },
    };

    yield {
        stepNumber: step++,
        entities: nodes().map((entity) => ({ ...entity, state: "sorted" as EntityState })),
        edges: [
            {
                id: "e-path",
                sourceId: "p-from",
                targetId: "p-to",
                label: "",
                state: "sorted",
                directed: false,
            },
        ],
        description: `Done: great-circle distance is ${distance.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { distance, c },
    };
}

/** The great-circle distance module, registered with the engine. */
const module: AlgorithmModule = {
    id: "great-circle-distance-haversine",
    name: "Great-Circle Distance (Haversine)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        from: [40.7128, -74.006],
        to: [51.5074, -0.1278],
        radius: 6371,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read both points as latitude and longitude, convert to radians",
        "dlat <- lat2 - lat1 and dlon <- lon2 - lon1",
        "a <- sin²(dlat/2) + cos(lat1)·cos(lat2)·sin²(dlon/2)",
        "c <- 2·atan2(√a, √(1-a))",
        "distance <- radius · c",
        "done: great-circle distance on the sphere",
    ],
    education: {
        intuition:
            "On a sphere the shortest route is an arc of a great circle, the spherical analogue of a straight line. The haversine formula measures half of that arc through the chord relationship: it combines the latitude and longitude differences so that the central angle follows from a simple trigonometric identity.",
        invariants: [
            "Latitudes and longitudes are used in radians inside the trigonometric functions.",
            "a lies in [0, 1] for valid coordinates, so both square roots are real.",
            "The central angle c lies in [0, π].",
        ],
        correctness:
            "For unit vectors u and v to the two points, the chord length is |u - v| and the haversine of the central angle c is (1 - cos c)/2 = |u - v|²/4. Expanding |u - v|² in latitude and longitude yields exactly a, so c = 2·atan2(√a, √(1-a)) recovers the central angle. Multiplying by the sphere radius converts angle to arc length.",
        complexityRationale:
            "A fixed number of trigonometric operations and arithmetic is performed, so time and space are O(1).",
        uses: [
            "Aviation and maritime route estimation",
            "Geographic information systems and mapping",
            "Proximity queries on location data",
        ],
        references: [
            "Sinnott, Virtues of the Haversine, Sky and Telescope 1984",
            "Weisstein, Haversine, MathWorld",
        ],
        workedExample:
            "New York (40.7128, -74.0060) to London (51.5074, -0.1278) gives a ≈ 0.1792 and c ≈ 0.8743 rad. With radius 6371 km the distance is about 5570 km.",
    },
};

export default module;
