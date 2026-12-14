/**
 * gnomonic-projection.ts - The Gnomonic Projection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Projects the sphere onto a plane tangent to it from the sphere's center.
 * With center latitude phi0 and longitude lambda0, a point at latitude phi and
 * longitude lambda maps to
 *
 *   denom = cos phi0 cos phi cos(dlambda) + sin phi0 sin phi
 *   x     = cos phi sin(dlambda) / denom
 *   y     = (cos phi0 sin phi - sin phi0 cos phi cos(dlambda)) / denom
 *
 * where dlambda = lambda - lambda0. Points on the far hemisphere have
 * denom <= 0 and cannot be projected. The defining property is that every
 * great circle becomes a straight line.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n sample points
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each projectable sample is a node on the tangent plane.
 *   - Points on the far hemisphere are reported and skipped.
 *   - Great circles are drawn as chains of edges, which come out straight.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The center of projection maps to the origin.
 *   - The antipode of the center has no image.
 *   - Angles are preserved locally but areas are badly distorted near the rim.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseInput(input: unknown): { centerLat: number; centerLon: number; samples: Pt[] } {
    const task =
        (input as { centerLat?: unknown; centerLon?: unknown; samples?: unknown } | null) ?? {};
    const centerLat = Math.min(Math.max(toNumber(task.centerLat), -80), 80);
    const centerLon = Math.max(-180, Math.min(180, toNumber(task.centerLon)));
    const raw = Array.isArray(task.samples) ? task.samples : [];
    const samples: Pt[] = [];
    for (const entry of raw) {
        if (Array.isArray(entry) && entry.length >= 2) {
            samples.push([toNumber(entry[0]), toNumber(entry[1])]);
        }
    }
    if (samples.length === 0) {
        return {
            centerLat: raw.length === 0 && task.centerLat === undefined ? 20 : centerLat,
            centerLon: raw.length === 0 && task.centerLon === undefined ? -10 : centerLon,
            samples: [
                [0, 0],
                [30, 20],
                [-25, 40],
                [60, -30],
                [10, 100],
                [-40, -80],
                [80, 10],
                [-70, -120],
                [45, 170],
                [5, -170],
            ],
        };
    }
    return { centerLat, centerLon, samples };
}

const DEG = Math.PI / 180;

function projectPoint(
    lat: number,
    lon: number,
    centerLat: number,
    centerLon: number,
): { x: number; y: number; denom: number } {
    const phi = lat * DEG;
    const lambda = lon * DEG;
    const phi0 = centerLat * DEG;
    const lambda0 = centerLon * DEG;
    const dlambda = lambda - lambda0;
    const denom =
        Math.cos(phi0) * Math.cos(phi) * Math.cos(dlambda) + Math.sin(phi0) * Math.sin(phi);
    return {
        x: (Math.cos(phi) * Math.sin(dlambda)) / denom,
        y:
            (Math.cos(phi0) * Math.sin(phi) -
                Math.sin(phi0) * Math.cos(phi) * Math.cos(dlambda)) /
            denom,
        denom,
    };
}

/**
 * Gnomonic projection generator.
 *
 * @param input `{ centerLat?: number, centerLon?: number, samples?: number[][] }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { centerLat, centerLon, samples } = parseInput(input);
    const scale = 45;
    const entities: VisualEntity[] = [
        {
            id: "origin",
            type: "node",
            label: "O",
            value: [0, 0],
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { x: 0, y: 0 },
        },
    ];
    const edges: VisualEdge[] = [];
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(0, `Center of projection at latitude ${centerLat} and longitude ${centerLon}.`, {
        centerLat,
        centerLon,
    });

    let firstVisible = true;
    for (let index = 0; index < samples.length; index += 1) {
        const [lat = 0, lon = 0] = samples[index] ?? [0, 0];
        if (index === 0) {
            yield snapshot(1, "For each sample point on the sphere:", {
                index,
                lat,
                lon,
            });
        }
        const dlambda = (lon - centerLon) * DEG;
        if (index === 0) {
            yield snapshot(2, `Longitude difference dlambda = ${(dlambda / DEG).toFixed(4)} degrees.`, {
                index,
                dlambda: Number(((dlambda / DEG)).toFixed(6)),
            });
        }
        const projected = projectPoint(lat, lon, centerLat, centerLon);
        if (index === 0) {
            yield snapshot(
                3,
                `denom = cos(phi0)cos(phi)cos(dlambda) + sin(phi0)sin(phi) = ${projected.denom.toFixed(4)}.`,
                { index, denom: Number(projected.denom.toFixed(6)) },
            );
        }
        if (projected.denom <= 0) {
            yield snapshot(4, `Point ${index} is on the far hemisphere: denom <= 0, so skip it.`, {
                index,
                lat,
                lon,
                visible: false,
            });
            continue;
        }
        if (firstVisible) {
            yield snapshot(5, `x = cos(phi)sin(dlambda) / denom = ${projected.x.toFixed(4)}.`, {
                index,
                x: Number(projected.x.toFixed(6)),
            });
            firstVisible = false;
        }
        entities.push({
            id: `g-${index}`,
            type: "node",
            label: `${index}`,
            value: [lat, lon],
            state: "comparing",
            x: projected.x * scale,
            y: -projected.y * scale,
            width: 0,
            height: 0,
            metadata: {
                x: Number(projected.x.toFixed(6)),
                y: Number(projected.y.toFixed(6)),
                lat,
                lon,
            },
        });
        yield snapshot(
            6,
            `Plot point ${index} at y = ${projected.y.toFixed(4)}.`,
            { index, x: Number(projected.x.toFixed(6)), y: Number(projected.y.toFixed(6)), visible: true },
        );
    }

    for (let circle = 0; circle < 2; circle += 1) {
        const tilt = 0.35 + circle * 0.7;
        const normalY = Math.cos(tilt);
        const normalZ = Math.sin(tilt);
        const previous: string[] = [];
        for (let sample = 0; sample <= 30; sample += 1) {
            const angle = (sample / 30) * Math.PI * 2 + circle * 0.4;
            const vx = Math.cos(angle);
            const vy = Math.sin(angle) * normalY;
            const vz = Math.sin(angle) * normalZ;
            const lat = Math.asin(Math.max(-1, Math.min(1, vz))) / DEG;
            const lon = Math.atan2(vy, vx) / DEG;
            const projected = projectPoint(lat, lon, centerLat, centerLon);
            if (projected.denom <= 0) {
                previous.length = 0;
                continue;
            }
            const id = `gc-${circle}-${sample}`;
            entities.push({
                id,
                type: "node",
                label: "",
                value: [lat, lon],
                state: "visited",
                x: projected.x * scale,
                y: -projected.y * scale,
                width: 0,
                height: 0,
                metadata: {
                    x: Number(projected.x.toFixed(6)),
                    y: Number(projected.y.toFixed(6)),
                    circle,
                },
            });
            const last = previous[previous.length - 1];
            if (last) {
                edges.push({
                    id: `gce-${circle}-${sample}`,
                    sourceId: last,
                    targetId: id,
                    label: "",
                    state: "visited",
                    directed: false,
                });
            }
            previous.push(id);
        }
        yield snapshot(7, `Great circle ${circle + 1} projects to a straight line.`, {
            circle,
            edges: edges.length,
        });
    }

    yield snapshot(8, "Done: the visible hemisphere is mapped onto the tangent plane.", {
        samples: samples.length,
        projected: entities.filter((entity) => entity.id.startsWith("g-")).length,
    });
}

/** The gnomonic projection module, registered with the engine. */
const module: AlgorithmModule = {
    id: "gnomonic-projection",
    name: "Gnomonic Projection",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { centerLat: 20, centerLon: -10 },
    visualType: "point",
    run,
    pseudocode: [
        "given center latitude phi0 and longitude lambda0",
        "for each point (phi, lambda) on the sphere",
        "  dlambda <- lambda - lambda0",
        "  denom <- cos(phi0)cos(phi)cos(dlambda) + sin(phi0)sin(phi)",
        "  if denom <= 0, the point is on the far hemisphere: skip",
        "  x <- cos(phi)sin(dlambda) / denom",
        "  y <- (cos(phi0)sin(phi) - sin(phi0)cos(phi)cos(dlambda)) / denom",
        "plot (x, y): every great circle becomes a straight line",
        "done: return the projected point",
    ],
    education: {
        intuition:
            "Imagine a glass globe with a flat sheet tangent to it at one point, and a lamp at the globe's center. Every feature is cast outward onto the sheet. Points near the contact point project gently; points near the horizon race off to infinity. Great circles lie in planes through the lamp, so their shadows are intersections of the sheet with planes, which are straight lines.",
        invariants: [
            "The projection center maps to the origin of the plane.",
            "Every projected point lies on the same side of the plane as the visible hemisphere.",
            "Great circles map to straight lines; rhumb lines do not.",
        ],
        correctness:
            "Work in the unit sphere with center c, east vector e1, and north vector e2. A point with unit vector v is projected along the ray from the origin to v until it meets the tangent plane at height dot(v, c) = 1, so the scale factor is 1/dot(v, c). Coordinates are dot(v, e1)/dot(v, c) and dot(v, e2)/dot(v, c), which expand to the latitude-longitude formulas used here. A great circle is the intersection of the sphere with a plane through the origin, so its image is the intersection of that plane with the tangent plane, a line.",
        complexityRationale:
            "Each sample costs a handful of trigonometric evaluations and arithmetic, so the work is linear in the number of samples. Storing every projected node and great-circle edge is linear as well.",
        uses: [
            "Navigation, where a straight line on the chart is a great-circle route",
            "Seismic and crystallographic stereographic-style data display",
            "Wide-angle camera and sky-projection models",
        ],
        references: [
            "Snyder, Map Projections: A Working Manual, USGS Professional Paper 1395 (1987)",
            "Weisstein, MathWorld entry on the Gnomonic Projection",
            "Calabretta and Greisen, 'Representations of celestial coordinates in FITS', Astronomy and Astrophysics (2002)",
        ],
        workedExample:
            "With the center at (20, -10), the point (30, 20) has dlambda = 30 degrees. Then denom = cos20 cos30 cos30 + sin20 sin30 = 0.9397*0.8660*0.8660 + 0.3420*0.5 = 0.7048 + 0.1710 = 0.8758, x = cos30 sin30 / 0.8758 = 0.4330/0.8758 = 0.4944, and y = (cos20 sin30 - sin20 cos30 cos30)/0.8758 = (0.4698 - 0.2566)/0.8758 = 0.2435.",
    },
};

export default module;
