/**
 * lambert-azimuthal-equal-area-projection.ts - Lambert Azimuthal Equal-Area
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Projects points of the unit sphere onto a disk while preserving area. With
 * the center at longitude 0 and latitude 0, a point at longitude lon and
 * latitude lat maps to
 *
 *   k = sqrt(2 / (1 + cos(lat) cos(lon)))
 *   x = k cos(lat) sin(lon),   y = k sin(lat)
 *
 * The inverse recovers the sphere coordinates from the radius rho:
 *
 *   c = 2 asin(rho / 2),  lat = asin(y sin(c) / rho)
 *   lon = atan2(x sin(c), rho cos(c))
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over the projected points
 *   Space: O(n) for the projected coordinates
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid points are nodes; neighbors on the latitude-longitude grid share edges.
 *   - The point being projected is YELLOW (comparing).
 *   - Projected points are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal-area: every spherical patch has the same area as its image.
 *   - The antipode of the center is the only singular point.
 *   - Shapes are distorted far from the center, but areas are not.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pair = [number, number];

const LON = [-60, 0, 60];
const LAT = [-45, 0, 45];
const SCHEMATIC_X = 250;
const SCHEMATIC_Y = 250;
const SCHEMATIC_SCALE = 2;
const PLANAR_SCALE = 90;

function rad(degrees: number): number {
    return (degrees * Math.PI) / 180;
}

function project(lonDeg: number, latDeg: number): Pair {
    const lon = rad(lonDeg);
    const lat = rad(latDeg);
    const denominator = Math.max(1e-12, 1 + Math.cos(lat) * Math.cos(lon));
    const k = Math.sqrt(2 / denominator);
    return [k * Math.cos(lat) * Math.sin(lon), k * Math.sin(lat)];
}

function invert(x: number, y: number): Pair {
    const rho = Math.hypot(x, y);
    if (rho < 1e-12) return [0, 0];
    const c = 2 * Math.asin(Math.min(1, rho / 2));
    const lat = Math.asin((y * Math.sin(c)) / rho);
    const lon = Math.atan2(x * Math.sin(c), rho * Math.cos(c));
    return [lon, lat];
}

function gridPoints(): Array<{ lon: number; lat: number }> {
    const points: Array<{ lon: number; lat: number }> = [];
    for (let latIndex = 0; latIndex < LAT.length; latIndex += 1) {
        for (let lonIndex = 0; lonIndex < LON.length; lonIndex += 1) {
            points.push({ lon: LON[lonIndex] ?? 0, lat: LAT[latIndex] ?? 0 });
        }
    }
    return points;
}

function patchAreas(): { spherical: number; planar: number; ratio: number } {
    const lon1 = -5;
    const lon2 = 5;
    const lat1 = -5;
    const lat2 = 5;
    const spherical = Math.abs(
        rad(lon2 - lon1) * (Math.sin(rad(lat2)) - Math.sin(rad(lat1))),
    );
    const corners: Pair[] = [
        project(lon1, lat1),
        project(lon2, lat1),
        project(lon2, lat2),
        project(lon1, lat2),
    ];
    let twice = 0;
    for (let i = 0; i < corners.length; i += 1) {
        const [x1, y1] = corners[i] ?? [0, 0];
        const [x2, y2] = corners[(i + 1) % corners.length] ?? [0, 0];
        twice += x1 * y2 - x2 * y1;
    }
    const planar = Math.abs(twice) / 2;
    return { spherical, planar, ratio: planar / spherical };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { detail?: boolean } | null) ?? {};
    const points = gridPoints();
    const projected = points.map((point) => project(point.lon, point.lat));

    let maxError = 0;
    points.forEach((point, index) => {
        const [x, y] = projected[index] ?? [0, 0];
        const [lon, lat] = invert(x, y);
        maxError = Math.max(
            maxError,
            Math.abs(lon - rad(point.lon)),
            Math.abs(lat - rad(point.lat)),
        );
    });
    const areas = patchAreas();

    const position = (index: number, reveal: number): Pair => {
        const point = points[index] ?? { lon: 0, lat: 0 };
        if (index <= reveal) {
            const [x, y] = projected[index] ?? [0, 0];
            return [SCHEMATIC_X + x * PLANAR_SCALE, SCHEMATIC_Y - y * PLANAR_SCALE];
        }
        return [
            SCHEMATIC_X + point.lon * SCHEMATIC_SCALE,
            SCHEMATIC_Y - point.lat * SCHEMATIC_SCALE,
        ];
    };

    const makeNodes = (reveal: number, active: number): VisualEntity[] =>
        points.map((point, index) => {
            const [x, y] = position(index, reveal);
            let state: EntityState = "idle";
            if (index === active) state = "comparing";
            else if (index <= reveal) state = "sorted";
            const [px, py] = projected[index] ?? [0, 0];
            return {
                id: `p-${index}`,
                type: "node" as const,
                label: `${point.lon},${point.lat}`,
                value: [point.lon, point.lat],
                state,
                x,
                y,
                width: 0,
                height: 0,
                metadata: { lon: point.lon, lat: point.lat, px, py },
            };
        });

    const makeEdges = (): VisualEdge[] => {
        const edges: VisualEdge[] = [];
        for (let latIndex = 0; latIndex < LAT.length; latIndex += 1) {
            for (let lonIndex = 0; lonIndex < LON.length; lonIndex += 1) {
                const index = latIndex * LON.length + lonIndex;
                if (lonIndex + 1 < LON.length) {
                    edges.push({
                        id: `h-${index}`,
                        sourceId: `p-${index}`,
                        targetId: `p-${index + 1}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
                if (latIndex + 1 < LAT.length) {
                    edges.push({
                        id: `v-${index}`,
                        sourceId: `p-${index}`,
                        targetId: `p-${index + LON.length}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return edges;
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(-1, -1),
        edges: makeEdges(),
        description: "A latitude-longitude grid on the unit sphere, drawn flat.",
        codeLineNumber: 0,
        layout: "point",
        meta: { count: points.length, detail: Boolean(task.detail) },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeNodes(-1, -1),
        edges: makeEdges(),
        description: "The scale factor k depends on the angular distance from the center.",
        codeLineNumber: 1,
        layout: "point",
        meta: { formula: "k = sqrt(2 / (1 + cos(lat) cos(lon)))" },
    };
    step += 1;

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index] ?? { lon: 0, lat: 0 };
        const [x, y] = projected[index] ?? [0, 0];
        yield {
            stepNumber: step,
            entities: makeNodes(index, index),
            edges: makeEdges(),
            description: `Project (${point.lon}, ${point.lat}) to (${x.toFixed(4)}, ${y.toFixed(4)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { index, lon: point.lon, lat: point.lat, px: x, py: y },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(points.length - 1, -1),
        edges: makeEdges(),
        description: `Invert the latitude with c = 2 asin(rho/2); worst round-trip error ${maxError.toExponential(
            2,
        )} radians.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { maxError },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeNodes(points.length - 1, -1),
        edges: makeEdges(),
        description: `Invert the longitude with atan2; worst round-trip error ${maxError.toExponential(
            2,
        )} radians.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { maxError },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeNodes(points.length - 1, -1),
        edges: makeEdges(),
        description: `Small patch: spherical area ${areas.spherical.toFixed(
            6,
        )}, planar area ${areas.planar.toFixed(6)}, ratio ${areas.ratio.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { spherical: areas.spherical, planar: areas.planar, ratio: areas.ratio },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeNodes(points.length - 1, -1),
        edges: makeEdges(),
        description: "Done: the projection is area-preserving and invertible.",
        codeLineNumber: 6,
        layout: "point",
        meta: { maxError, ratio: areas.ratio },
    };
}

const module: AlgorithmModule = {
    id: "lambert-azimuthal-equal-area-projection",
    name: "Lambert Azimuthal Equal-Area Projection",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { detail: false },
    visualType: "point",
    run,
    pseudocode: [
        "start from a latitude-longitude grid on the unit sphere",
        "k <- sqrt(2 / (1 + cos(lat) cos(lon)))",
        "x <- k cos(lat) sin(lon), y <- k sin(lat)",
        "inverse: c <- 2 asin(rho / 2) and lat <- asin(y sin(c) / rho)",
        "inverse: lon <- atan2(x sin(c), rho cos(c))",
        "area check: the planar patch area equals the spherical patch area",
        "done: every grid point is projected and inverted",
    ],
    education: {
        intuition:
            "A flat map cannot keep shape, distance, and area all at once. Lambert's azimuthal projection gives up shape and distance but keeps area: a small patch of the globe and its image on the map have the same size. The scale factor grows with distance from the center in exactly the amount needed to compensate for the sphere's curvature.",
        invariants: [
            "The radius rho never exceeds 2, the image of the antipode.",
            "Every projected point inverts back to its original longitude and latitude.",
            "The area of any small spherical patch equals the area of its image.",
        ],
        correctness:
            "The area element of the sphere in polar coordinates around the center is sin(rho_sphere) d rho d theta, where rho_sphere is the angular distance. The projection maps that distance to rho = 2 sin(rho_sphere / 2), whose derivative makes the Jacobian rho d rho d theta exactly equal to sin(rho_sphere) d rho_sphere d theta. The Jacobian is therefore 1, so areas are preserved, and the inverse formulas are the algebraic solution of the forward map.",
        complexityRationale:
            "Each point costs a constant number of trigonometric operations, so n points take O(n) time and O(n) space for their coordinates.",
        uses: [
            "Equal-area world and regional maps",
            "Seismic and astronomical all-sky maps",
            "Density plots where area must not distort totals",
        ],
        references: [
            "Lambert, Anmerkungen und Zusätze zur Entwerfung der Land- und Himmelscharten, 1772",
            "Snyder, Map Projections: A Working Manual, USGS Professional Paper 1395",
            "Borradaile, Statistics of Earth Science Data, equal-area projections",
        ],
        workedExample:
            "The north pole (0, 90) maps to (0, sqrt 2), and the equator point (90, 0) maps to (sqrt 2, 0). A 10 by 10 degree patch near the center has spherical area about 0.030425 and planar area within a fraction of a percent of it.",
    },
};

export default module;
