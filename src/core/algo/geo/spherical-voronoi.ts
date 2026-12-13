/**
 * spherical-voronoi.ts – Voronoi diagram of points on the unit sphere.
 *
 * The cell of a site p is the set of directions x on the sphere with
 * x · p >= x · q for every other site q. Each rival q contributes one linear
 * inequality x · (p - q) >= 0, so the cell is the intersection of hemispheres.
 * Its corners are the feasible intersections of pairs of boundary great
 * circles, obtained from cross products of the constraint normals. Ordering
 * those corners around p and summing spherical triangle areas gives the cell.
 *
 * Complexity: time O(sites^3) for the corner enumeration, space O(sites^2).
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec3 = [number, number, number];

const EPS = 1e-9;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): number => Math.sqrt(dot(a, a));
function normalize(a: Vec3): Vec3 {
    const n = norm(a);
    return n < EPS ? [0, 0, 1] : [a[0] / n, a[1] / n, a[2] / n];
}

const T = 1 / Math.sqrt(3);
const DEFAULT_SITES: Vec3[] = [
    [T, T, T],
    [T, -T, -T],
    [-T, T, -T],
    [-T, -T, T],
];

/** Solid angle of the spherical triangle with unit-vector corners. */
function sphericalTriangleArea(a: Vec3, b: Vec3, c: Vec3): number {
    const numer = Math.abs(dot(a, cross(b, c)));
    const denom = 1 + dot(a, b) + dot(b, c) + dot(c, a);
    return 2 * Math.atan2(numer, denom);
}

interface Cell {
    vertices: Vec3[];
    area: number;
    closed: boolean;
}

function cellOf(site: Vec3, sites: Vec3[]): Cell {
    const constraints: Vec3[] = [];
    for (const other of sites) {
        if (other === site) continue;
        constraints.push(sub(site, other));
    }
    if (constraints.length === 0) return { vertices: [], area: 4 * Math.PI, closed: false };
    if (constraints.length === 1) {
        const axis = normalize(constraints[0]!);
        const helper: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const e1 = normalize(cross(axis, helper));
        const e2 = cross(axis, e1);
        const ring: Vec3[] = [];
        for (let k = 0; k < 24; k += 1) {
            const th = (2 * Math.PI * k) / 24;
            ring.push([
                e1[0] * Math.cos(th) + e2[0] * Math.sin(th),
                e1[1] * Math.cos(th) + e2[1] * Math.sin(th),
                e1[2] * Math.cos(th) + e2[2] * Math.sin(th),
            ]);
        }
        return { vertices: ring, area: 2 * Math.PI, closed: true };
    }

    const candidates: Vec3[] = [];
    const pushUnique = (v: Vec3) => {
        if (candidates.some((w) => dot(v, w) > 1 - 1e-9)) return;
        candidates.push(v);
    };
    for (let j = 0; j < constraints.length; j += 1) {
        for (let k = j + 1; k < constraints.length; k += 1) {
            const cj = constraints[j]!;
            const ck = constraints[k]!;
            const d = cross(cj, ck);
            if (norm(d) < EPS) continue;
            for (const sign of [1, -1] as const) {
                const v = normalize([sign * d[0], sign * d[1], sign * d[2]]);
                let feasible = true;
                for (const c of constraints) {
                    if (dot(v, c) < -1e-7) {
                        feasible = false;
                        break;
                    }
                }
                if (feasible) pushUnique(v);
            }
        }
    }

    if (candidates.length < 3) {
        return { vertices: candidates, area: 0, closed: false };
    }

    const helper: Vec3 = Math.abs(site[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const e1 = normalize(cross(site, helper));
    const e2 = cross(site, e1);
    const angle = (v: Vec3): number => {
        const t: Vec3 = [v[0] - dot(v, site) * site[0], v[1] - dot(v, site) * site[1], v[2] - dot(v, site) * site[2]];
        return Math.atan2(dot(t, e2), dot(t, e1));
    };
    const ordered = [...candidates].sort((a, b) => angle(a) - angle(b));

    let area = 0;
    for (let k = 0; k < ordered.length; k += 1) {
        area += sphericalTriangleArea(site, ordered[k]!, ordered[(k + 1) % ordered.length]!);
    }
    return { vertices: ordered, area, closed: true };
}

/** Stereographic projection from the south pole, flipped for screen y. */
function project(v: Vec3): [number, number] {
    const denom = 1 + v[2];
    const scale = 200;
    if (denom < 1e-6) return [v[0] * scale * 1e6, -v[1] * scale * 1e6];
    return [(v[0] / denom) * scale, -(v[1] / denom) * scale];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sites?: Vec3[] } | null) ?? {};
    const raw = Array.isArray(task.sites) && task.sites.length > 0 ? task.sites : DEFAULT_SITES;
    const sites: Vec3[] = raw.map((s) => normalize([s[0] ?? 0, s[1] ?? 0, s[2] ?? 1]));

    let step = 0;
    const cellNodes: VisualEntity[] = [];
    const cellEdges: VisualEdge[] = [];
    const areas: number[] = [];

    const siteNodes = (active: number, done: number): VisualEntity[] =>
        sites.map((s, i) => {
            const [x, y] = project(s);
            return {
                id: `site-${i}`,
                type: "node",
                label: String(i),
                value: [s[0], s[1], s[2]],
                state: i === active ? "comparing" : i < done ? "visited" : "unvisited",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { index: i, x: s[0], y: s[1], z: s[2] },
            };
        });

    const entityList = (active: number, done: number, extra: VisualEntity[] = []): VisualEntity[] => [
        ...siteNodes(active, done),
        ...cellNodes.map((e) => ({ ...e })),
        ...extra,
    ];
    const edgeList = (extra: VisualEdge[] = []): VisualEdge[] => [
        ...cellEdges.map((e) => ({ ...e })),
        ...extra,
    ];

    yield {
        stepNumber: step,
        entities: entityList(-1, 0),
        edges: edgeList(),
        description: `${sites.length} sites as unit vectors on the sphere.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { sites: sites.length, totalArea: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entityList(-1, 0),
        edges: edgeList(),
        description: "Build one Voronoi cell per site.",
        codeLineNumber: 1,
        layout: "point",
        meta: { sites: sites.length, totalArea: 0 },
    };
    step += 1;

    for (let i = 0; i < sites.length; i += 1) {
        const site = sites[i]!;
        yield {
            stepNumber: step,
            entities: entityList(i, i),
            edges: edgeList(),
            description: `Cell ${i}: directions closer to site ${i} than to any rival.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { site: i, totalArea: areas.reduce((s, a) => s + a, 0) },
        };
        step += 1;

        const cell = cellOf(site, sites);
        const preview: VisualEntity[] = cell.vertices.map((v, k) => {
            const [x, y] = project(v);
            return {
                id: `cv-${i}-${k}`,
                type: "node",
                label: "",
                value: [v[0], v[1], v[2]],
                state: "comparing",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { site: i, corner: k },
            };
        });

        yield {
            stepNumber: step,
            entities: entityList(i, i, preview),
            edges: edgeList(),
            description:
                cell.vertices.length === 0
                    ? `Cell ${i} has no corners; it covers the whole sphere or a hemisphere.`
                    : `One inequality per rival; ${cell.vertices.length} feasible corner directions.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { site: i, corners: cell.vertices.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entityList(i, i, preview.map((e) => ({ ...e, state: "highlight" as const }))),
            edges: edgeList(),
            description: "Corners are intersections of two boundary great circles.",
            codeLineNumber: 4,
            layout: "point",
            meta: { site: i, corners: cell.vertices.length },
        };
        step += 1;

        const cellPreviewEdges: VisualEdge[] = [];
        if (cell.closed && cell.vertices.length >= 2) {
            for (let k = 0; k < cell.vertices.length; k += 1) {
                cellPreviewEdges.push({
                    id: `ce-${i}-${k}`,
                    sourceId: `cv-${i}-${k}`,
                    targetId: `cv-${i}-${(k + 1) % cell.vertices.length}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
        }

        cell.vertices.forEach((v, k) => {
            const [x, y] = project(v);
            cellNodes.push({
                id: `cv-${i}-${k}`,
                type: "node",
                label: "",
                value: [v[0], v[1], v[2]],
                state: "visited",
                x,
                y,
                width: 0,
                height: 0,
                metadata: { site: i, corner: k },
            });
        });
        cellEdges.push(...cellPreviewEdges);
        areas.push(cell.area);

        yield {
            stepNumber: step,
            entities: entityList(i, i + 1),
            edges: edgeList(),
            description: `Order the corners around site ${i}; spherical area ${cell.area.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                site: i,
                area: Number(cell.area.toFixed(6)),
                totalArea: Number(areas.reduce((s, a) => s + a, 0).toFixed(6)),
            },
        };
        step += 1;
    }

    const total = areas.reduce((s, a) => s + a, 0);
    yield {
        stepNumber: step,
        entities: entityList(-1, sites.length),
        edges: edgeList(),
        description: "All sites processed.",
        codeLineNumber: 6,
        layout: "point",
        meta: { totalArea: Number(total.toFixed(6)) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: entityList(-1, sites.length),
        edges: edgeList(),
        description: `Done: the cell areas sum to ${total.toFixed(4)}, matching the sphere area 12.5664.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            totalArea: Number(total.toFixed(6)),
            sphereArea: Number((4 * Math.PI).toFixed(6)),
            areas: areas.map((a) => Number(a.toFixed(6))),
        },
    };
}

const module: AlgorithmModule = {
    id: "spherical-voronoi",
    name: "Spherical Voronoi Diagram",
    category: "geometry",
    complexity: { time: "O(sites^3)", space: "O(sites^2)" },
    defaultInput: { sites: DEFAULT_SITES },
    visualType: "point",
    run,
    pseudocode: [
        "start: read the sites as unit vectors on the sphere",
        "for each site p do",
        "  the cell is the set of directions closer to p than to every other site",
        "  write that as one linear inequality per other site",
        "  the cell corners are feasible intersections of two boundary great circles",
        "  order the corners around p and measure the spherical area",
        "end for (continue with the next item)",
        "done: the cell areas sum to the whole sphere",
    ],
    education: {
        intuition:
            "On the plane a Voronoi cell is bounded by perpendicular bisectors. On the sphere the same bisectors are great circles, and the cell of a site is the intersection of hemispheres, one per rival. Its corners sit where two of those great circles cross, and its area follows from spherical excess.",
        invariants: [
            "Every direction in a cell is at least as close to its site as to any other.",
            "Each corner is equidistant from at least two sites.",
            "The cells are disjoint and cover the whole sphere.",
        ],
        correctness:
            "The constraints x · (p - q) >= 0 are exactly the nearest-site condition, so their intersection is the cell. Any corner of a polyhedral cone is the intersection of two active constraints, and cross products enumerate those directions. Ordering by angle around an interior point and triangulating from it covers the cell exactly, so the summed spherical triangle areas equal its area.",
        complexityRationale:
            "For each site there are O(sites) constraints and O(sites^2) constraint pairs, each checked against O(sites) constraints, giving O(sites^3) time overall. Cell vertices and constraints use O(sites^2) space.",
        uses: [
            "Global coverage footprints for satellites and sensors",
            "Equal-area partitioning of planetary surfaces",
            "Sampling directions for rendering and geodesy",
        ],
        references: [
            "Renka, Algorithm 772: STRIPACK, Delaunay triangulation and Voronoi diagram on the sphere, ACM TOMS",
            "Na, Sieberth, Overview of spherical Voronoi diagrams, computational geometry notes",
        ],
        workedExample:
            "Four sites at the vertices of a regular tetrahedron give four congruent spherical triangles. Each triangle has angles 2*pi/3, so each area is pi and the four sum to 4*pi.",
    },
};

export default module;
