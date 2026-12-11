/**
 * spherical-polygon-area.ts – Area of a latitude-longitude polygon on a sphere
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A polygon drawn on a globe is not a flat shape, so the shoelace formula does
 * not apply. When each edge is straight in longitude-latitude coordinates, the
 * enclosed solid angle can be integrated exactly. The Chamberlain-Duquette
 * form walks the vertices and accumulates
 *
 *   E = Σ (λ_i+1 − λ_i) · (2 + sin φ_i + sin φ_i+1)
 *
 * where φ is latitude and λ is longitude in radians. The signed area is
 * R² · E / 2 and the enclosed area is its absolute value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass over the vertices
 *   Space: O(1) – a single running sum
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are BLUE nodes placed by longitude and latitude.
 *   - The edge being measured is YELLOW (comparing).
 *   - The closing edge turns GREEN (sorted) once the sum is complete.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Reversing the vertex order negates the signed area.
 *   - The result is independent of the starting vertex.
 *   - A polygon around a pole needs a longitude cut and is excluded here.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type LatLon = [number, number];

const EARTH_RADIUS_KM = 6371.0088;
const SCALE = 3;

/** Convert degrees to radians. */
function rad(degrees: number): number {
    return (degrees * Math.PI) / 180;
}

/** Build node entities for the polygon vertices. */
function makeNodes(polygon: LatLon[]): VisualEntity[] {
    return polygon.map(([lat, lon], index) => ({
        id: `v-${index}`,
        type: "node" as const,
        label: `${index}`,
        value: [lat, lon],
        state: "unvisited" as const,
        x: lon * SCALE,
        y: -lat * SCALE,
        width: 0,
        height: 0,
        metadata: { index, lat, lon },
    }));
}

/** Build the closed polygon edges. */
function makeEdges(count: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < count; i += 1) {
        edges.push({
            id: `e-${i}`,
            sourceId: `v-${i}`,
            targetId: `v-${(i + 1) % count}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    return edges;
}

/** Snapshot entities with one edge and its endpoints highlighted. */
function highlight(
    nodes: VisualEntity[],
    edges: VisualEdge[],
    edgeIndex: number,
    edgeState: VisualEdge["state"],
    nodeState: VisualEntity["state"],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities = nodes.map((node, index) => ({
        ...node,
        state:
            index === edgeIndex || index === (edgeIndex + 1) % nodes.length
                ? nodeState
                : node.state,
    }));
    const nextEdges = edges.map((edge, index) => ({
        ...edge,
        state: index === edgeIndex ? edgeState : edge.state,
    }));
    return { entities, edges: nextEdges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: LatLon[]; radiusKm?: number } | null) ?? {};
    const polygon: LatLon[] =
        Array.isArray(task.polygon) && task.polygon.length >= 3
            ? task.polygon
            : [
                  [47.61, -122.33],
                  [40.71, -74.0],
                  [25.76, -80.19],
                  [32.72, -117.16],
              ];
    const radius = typeof task.radiusKm === "number" && task.radiusKm > 0 ? task.radiusKm : EARTH_RADIUS_KM;
    const n = polygon.length;

    let step = 0;
    const nodes = makeNodes(polygon);
    const edges = makeEdges(n);

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Area of a ${n}-vertex polygon on a sphere of radius ${radius.toFixed(1)} km.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: n, radiusKm: radius },
    };
    step += 1;

    const latRad = polygon.map(([lat]) => rad(lat));
    const lonRad = polygon.map(([, lon]) => rad(lon));

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: "Converted every latitude and longitude from degrees to radians.",
        codeLineNumber: 1,
        layout: "point",
        meta: { latRad, lonRad },
    };
    step += 1;

    let sum = 0;
    for (let i = 0; i < n; i += 1) {
        const j = (i + 1) % n;
        const lat1 = latRad[i] ?? 0;
        const lat2 = latRad[j] ?? 0;
        const lon1 = lonRad[i] ?? 0;
        const lon2 = lonRad[j] ?? 0;
        const dLon = lon2 - lon1;
        const weight = 2 + Math.sin(lat1) + Math.sin(lat2);

        yield {
            stepNumber: step,
            entities: highlight(nodes, edges, i, "comparing", "comparing").entities,
            edges: highlight(nodes, edges, i, "comparing", "comparing").edges,
            description: `Edge ${i}: longitude difference λ${j} − λ${i} = ${dLon.toFixed(5)} rad.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { edge: i, dLon },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: highlight(nodes, edges, i, "comparing", "comparing").entities,
            edges: highlight(nodes, edges, i, "comparing", "comparing").edges,
            description: `Edge ${i}: weight 2 + sin φ${i} + sin φ${j} = ${weight.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { edge: i, weight },
        };
        step += 1;

        const term = dLon * weight;
        sum += term;

        yield {
            stepNumber: step,
            entities: highlight(nodes, edges, i, "visited", "visited").entities,
            edges: highlight(nodes, edges, i, "visited", "visited").edges,
            description: `Edge ${i}: added ${term.toFixed(5)}; running sum is ${sum.toFixed(5)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { edge: i, term, sum },
        };
        step += 1;
    }

    const signedArea = (radius * radius * sum) / 2;

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Multiply the sum by R² / 2: signed area ${signedArea.toFixed(1)} km².`,
        codeLineNumber: 5,
        layout: "point",
        meta: { sum, signedArea },
    };
    step += 1;

    const enclosed = Math.abs(signedArea);

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: "sorted" as const })),
        edges: edges.map((edge) => ({ ...edge, state: "path" as const })),
        description: `The absolute value is the enclosed area: ${enclosed.toFixed(1)} km².`,
        codeLineNumber: 6,
        layout: "point",
        meta: { enclosed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node, state: "sorted" as const })),
        edges: edges.map((edge) => ({ ...edge, state: "path" as const })),
        description: `Done: the polygon covers ${enclosed.toFixed(1)} km² of the sphere.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { enclosed, signedArea },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Latitude and longitude form a curved coordinate grid, so a polygon on a globe cannot be measured with flat geometry. Sweeping around the boundary and integrating the sphere's surface element gives the enclosed solid angle exactly. The Chamberlain-Duquette sum is that integral written as one weighted longitude difference per edge.",
        invariants: [
            "The running sum changes only when an edge is added.",
            "Reversing the vertex order flips the sign but not the magnitude.",
            "Rotating the starting vertex leaves the sum unchanged.",
        ],
        correctness:
            "The sphere's area element is R² cos φ dφ dλ. Applying Green's theorem in the longitude-latitude plane to a region that avoids the poles turns the double integral into a boundary integral, and the trapezoidal weight 2 + sin φ_i + sin φ_i+1 is exactly the antiderivative contribution of one straight edge. Summing over the closed boundary therefore equals twice the enclosed solid angle, so half of it times R² is the signed area.",
        complexityRationale:
            "Every vertex is visited once and only constant work is done per edge, so the time is O(n). The algorithm keeps one running sum plus the vertex arrays, which is O(n) for the input and O(1) additional space.",
        uses: [
            "Measuring the area of countries, watersheds, and service regions",
            "Validating geospatial polygons before storing them in a database",
            "Estimating the footprint of satellite imagery or land parcels",
        ],
        references: [
            "Chamberlain and Duquette, Some Algorithms for Polygons on a Sphere, JPL Publication 07-3 (2007)",
            "Todhunter, Spherical Trigonometry, Macmillan (1886)",
        ],
        workedExample:
            "Take the latitude band from the equator to 20° north between longitudes 0° and 30°. The exact area is R² · (π/6) · sin 20°. The four edges give longitude differences π/6, 0, −π/6, 0 with weights 2, 4, 2 + 2 sin 20°, 2, and the weighted sum is −2 · π/6 · sin 20°, whose magnitude matches the exact area.",
    },

    id: "spherical-polygon-area",
    name: "Spherical Polygon Area",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        polygon: [
            [47.61, -122.33],
            [40.71, -74.0],
            [25.76, -80.19],
            [32.72, -117.16],
        ],
        radiusKm: EARTH_RADIUS_KM,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from the polygon's latitude-longitude vertices",
        "convert every latitude and longitude to radians",
        "for each edge, take the longitude difference",
        "weight it by 2 + sin(lat1) + sin(lat2)",
        "add the weighted difference to the running sum",
        "multiply the sum by R² / 2 to get the signed area",
        "take the absolute value to get the enclosed area",
        "done: report the area in square kilometers",
    ],
};

export default module;
