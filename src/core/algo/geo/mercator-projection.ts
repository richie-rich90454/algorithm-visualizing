/**
 * mercator-projection.ts – Project the sphere onto a conformal cylinder.
 *
 * Mercator keeps every angle intact: tiny circles on the globe become tiny
 * circles on the map. Longitude maps linearly, while latitude is stretched by
 * the inverse of its cosine so that the vertical and horizontal scale factors
 * match. The price is unbounded area growth near the poles, which is why
 * Greenland looks larger than Africa.
 *
 * Time O(n) for n graticule samples, Space O(n).
 */
import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const RADIUS = 10;
const MERIDIANS = [-180, -120, -60, 0, 60, 120];
const PARALLELS = [-60, -30, 0, 30, 60];
const SAMPLE_STEP = 15;

interface GeoPoint {
    lon: number;
    lat: number;
}

interface Curve {
    id: string;
    kind: "meridian" | "parallel";
    points: GeoPoint[];
}

function toRadians(deg: number): number {
    return (deg * Math.PI) / 180;
}

/** Forward Mercator map: longitude and latitude in degrees to planar coordinates. */
export function projectMercator(lonDeg: number, latDeg: number, radius = RADIUS): [number, number] {
    const lon = toRadians(lonDeg);
    const lat = toRadians(latDeg);
    return [radius * lon, radius * Math.log(Math.tan(Math.PI / 4 + lat / 2))];
}

/** Inverse Mercator map: planar coordinates back to longitude and latitude in degrees. */
export function inverseMercator(x: number, y: number, radius = RADIUS): [number, number] {
    const lon = (x / radius) * (180 / Math.PI);
    const lat = (2 * Math.atan(Math.exp(y / radius)) - Math.PI / 2) * (180 / Math.PI);
    return [lon, lat];
}

function graticule(sampleStep: number): Curve[] {
    const curves: Curve[] = [];
    MERIDIANS.forEach((lon) => {
        const points: GeoPoint[] = [];
        for (let lat = -75; lat <= 75; lat += sampleStep) points.push({ lon, lat });
        curves.push({ id: `meridian-${lon}`, kind: "meridian", points });
    });
    PARALLELS.forEach((lat) => {
        const points: GeoPoint[] = [];
        for (let lon = -180; lon <= 180; lon += sampleStep) points.push({ lon, lat });
        curves.push({ id: `parallel-${lat}`, kind: "parallel", points });
    });
    return curves;
}

function rhumbPoints(): GeoPoint[] {
    const start: GeoPoint = { lon: -150, lat: -45 };
    const end: GeoPoint = { lon: 150, lat: 45 };
    const [x0, y0] = projectMercator(start.lon, start.lat);
    const [x1, y1] = projectMercator(end.lon, end.lat);
    const out: GeoPoint[] = [];
    for (let i = 0; i <= 40; i += 1) {
        const t = i / 40;
        const [lon, lat] = inverseMercator(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        out.push({ lon, lat });
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { radius?: number; sampleStep?: number } | null) ?? {};
    const radius = task.radius ?? RADIUS;
    const sampleStep = task.sampleStep ?? SAMPLE_STEP;
    const curves = graticule(sampleStep);
    const rhumb = rhumbPoints();
    let step = 0;

    const frame = (
        description: string,
        line: number,
        visibleCurves: number,
        marker: "sphere" | "point" | "x" | "xy" | null,
        rhumbVisible: boolean,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const addCurve = (curve: Curve) => {
            curve.points.forEach((p, k) => {
                const [x, y] = projectMercator(p.lon, p.lat, radius);
                entities.push({
                    id: `${curve.id}-${k}`,
                    type: "node",
                    label: "",
                    value: [p.lon, p.lat],
                    state: curve.kind === "meridian" ? "highlight" : "sorted",
                    x,
                    y,
                    width: 0,
                    height: 0,
                    metadata: { lon: p.lon, lat: p.lat, x, y, kind: curve.kind },
                });
                if (k > 0) {
                    edges.push({
                        id: `${curve.id}-e-${k}`,
                        sourceId: `${curve.id}-${k - 1}`,
                        targetId: `${curve.id}-${k}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            });
        };
        for (let i = 0; i < visibleCurves && i < curves.length; i += 1) addCurve(curves[i] as Curve);
        if (marker !== null) {
            const lon = 30;
            const lat = 45;
            const [px, py] = projectMercator(lon, lat, radius);
            const position: Record<string, [number, number, string]> = {
                sphere: [0, 0, "sphere"],
                point: [0, 0, `λ=${lon}° φ=${lat}°`],
                x: [px, 0, `x = Rλ`],
                xy: [px, py, `y = R ln tan(π/4 + φ/2)`],
            };
            const [x, y, label] = position[marker] as [number, number, string];
            entities.push({
                id: "marker",
                type: "node",
                label,
                value: [lon, lat],
                state: marker === "xy" ? "highlight" : "active",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { lon, lat, x, y },
            });
            if (marker === "x" || marker === "xy") {
                entities.push({
                    id: "marker-origin",
                    type: "node",
                    label: "0",
                    value: 0,
                    state: "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { x: 0, y: 0 },
                });
                edges.push({
                    id: "marker-x",
                    sourceId: "marker-origin",
                    targetId: marker === "x" ? "marker" : "marker-x-base",
                    label: "x",
                    state: "path",
                    directed: true,
                });
            }
            if (marker === "xy") {
                entities.push({
                    id: "marker-x-base",
                    type: "node",
                    label: "",
                    value: 0,
                    state: "idle",
                    x: px,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { x: px, y: 0 },
                });
                edges.push({
                    id: "marker-y",
                    sourceId: "marker-x-base",
                    targetId: "marker",
                    label: "y",
                    state: "path",
                    directed: true,
                });
            }
        }
        if (rhumbVisible) {
            rhumb.forEach((p, k) => {
                const [x, y] = projectMercator(p.lon, p.lat, radius);
                entities.push({
                    id: `rhumb-${k}`,
                    type: "node",
                    label: "",
                    value: [p.lon, p.lat],
                    state: "path",
                    x,
                    y,
                    width: 0,
                    height: 0,
                    metadata: { lon: p.lon, lat: p.lat, x, y },
                });
                if (k > 0) {
                    edges.push({
                        id: `rhumb-e-${k}`,
                        sourceId: `rhumb-${k - 1}`,
                        targetId: `rhumb-${k}`,
                        label: "",
                        state: "path",
                        directed: false,
                    });
                }
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { curves: visibleCurves, radius, rhumb: rhumbVisible ? 1 : 0 },
        };
    };

    yield frame("Start with the sphere graticule.", 0, 0, "sphere", false);
    yield frame("Take a point with longitude λ and latitude φ.", 1, 0, "point", false);
    yield frame("Set x = R λ: longitude maps linearly.", 2, 0, "x", false);
    yield frame("Set y = R ln tan(π/4 + φ/2): latitude stretches toward the poles.", 3, 0, "xy", false);
    for (let i = 0; i < curves.length; i += 1) {
        const c = curves[i] as Curve;
        yield frame(`Plot ${c.kind} ${c.points[0]?.lon ?? 0}°.`, 4, i + 1, null, false);
    }
    yield frame("A rhumb line of constant bearing becomes a straight line.", 5, curves.length, null, true);
    yield frame("Done: angles are preserved, areas are not.", 6, curves.length, null, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Wrap the globe in a cylinder and shine a light from its center. Every point lands on the cylinder, which you then unroll. The horizontal direction is just longitude, but near the poles a small step in latitude covers much more paper, so latitude is stretched by exactly the amount needed to keep the horizontal and vertical scales equal. That equal scaling is what preserves angles.",
        invariants: [
            "Meridians become equally spaced vertical lines.",
            "Parallels become horizontal lines whose spacing grows toward the poles.",
            "The local scale factor is the same in every direction at each point.",
            "A curve of constant bearing (a rhumb line) maps to a straight line.",
        ],
        correctness:
            "On the sphere the metric is ds² = R²cos²φ dλ² + R² dφ². Under x = Rλ and y = R artanh(sin φ) the map metric becomes dx² + dy² = R² dλ² + R² sec²φ dφ² = sec²φ (R²cos²φ dλ² + R² dφ²). The last factor is a positive multiple of the sphere metric, so the map is conformal with scale sec φ. Since a conformal map sends paths of constant bearing to paths of constant direction, rhumb lines are straight.",
        complexityRationale:
            "Each graticule sample is projected once with a constant-time formula, so drawing n samples costs O(n). The frames store the projected points, which is O(n) space.",
        uses: [
            "Navigation charts where compass bearings are straight lines",
            "Web map tiles at low latitudes",
            "Interactive map projections for teaching",
            "Texture mapping on the sphere",
        ],
        references: [
            "Snyder, Map Projections: A Working Manual, US Geological Survey Professional Paper 1395 (1987)",
            "Weisstein, Mercator Projection, MathWorld",
        ],
        workedExample:
            "At latitude 45° the scale factor is sec 45° = √2 ≈ 1.414. A degree of latitude therefore occupies √2 times as much paper as a degree of longitude on the equator. A ship sailing northeast at 45° keeps the same bearing, so its track is the straight line y = x on the map, even though on the globe it spirals toward the pole.",
    },
    id: "mercator-projection",
    name: "Mercator Projection",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { radius: RADIUS, sampleStep: SAMPLE_STEP },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the sphere graticule",
        "take a point with longitude λ and latitude φ",
        "set x = R λ",
        "set y = R ln tan(π/4 + φ/2)",
        "plot the projected meridians and parallels",
        "a rhumb line of constant bearing becomes a straight line",
        "done: the map is conformal but distorts area",
    ],
};

export default module;
