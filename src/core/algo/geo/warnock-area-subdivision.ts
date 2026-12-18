/**
 * warnock-area-subdivision.ts – Warnock area subdivision.
 *
 * Warnock's algorithm solves hidden-surface removal by recursive subdivision.
 * A rectangular window is classified against all polygons: it is empty when
 * nothing crosses it, filled when a single polygon covers it, and crossing
 * otherwise. Crossing windows are split into four quadrants and the process
 * repeats until every window is a leaf. The cost is driven by how quickly the
 * polygons separate, and the output is a set of classified rectangles.
 *
 * Complexity: time O(leaves · polygons · edges), space O(leaves).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Poly = Pt[];

const SCALE = 30;
const DEFAULT_VIEWPORT: [number, number, number, number] = [0, 0, 8, 8];
const DEFAULT_POLYGONS: Poly[] = [
    [
        [1, 1],
        [7, 1],
        [4, 6],
    ],
    [
        [2, 3],
        [6, 3],
        [4, 7],
    ],
];

interface Region {
    id: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    depth: number;
    status: "open" | "outside" | "inside" | "partial";
    owner: number;
}

function pointOnSegment(p: Pt, a: Pt, b: Pt): boolean {
    const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(cross) > 1e-9) return false;
    return (
        p[0] >= Math.min(a[0], b[0]) - 1e-9 &&
        p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
        p[1] >= Math.min(a[1], b[1]) - 1e-9 &&
        p[1] <= Math.max(a[1], b[1]) + 1e-9
    );
}

/** Even-odd point-in-polygon test that treats the boundary as inside. */
function pointInPolygon(p: Pt, poly: Poly): boolean {
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (a && b && pointOnSegment(p, a, b)) return true;
    }
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
        const pi = poly[i];
        const pj = poly[j];
        if (!pi || !pj) continue;
        const crosses = pi[1] > p[1] !== pj[1] > p[1];
        if (crosses) {
            const x = pi[0] + ((p[1] - pi[1]) * (pj[0] - pi[0])) / (pj[1] - pi[1]);
            if (x > p[0]) inside = !inside;
        }
    }
    return inside;
}

/** Liang-Barsky clip: does segment a-b touch the closed rectangle? */
function segmentIntersectsRect(
    a: Pt,
    b: Pt,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
): boolean {
    let t0 = 0;
    let t1 = 1;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const p = [-dx, dx, -dy, dy];
    const q = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
    for (let i = 0; i < 4; i += 1) {
        const pi = p[i] ?? 0;
        const qi = q[i] ?? 0;
        if (Math.abs(pi) < 1e-12) {
            if (qi < 0) return false;
        } else {
            const r = qi / pi;
            if (pi < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
        }
    }
    return true;
}

function polyIntersectsRect(r: Region, poly: Poly): boolean {
    const corners: Pt[] = [
        [r.x0, r.y0],
        [r.x1, r.y0],
        [r.x1, r.y1],
        [r.x0, r.y1],
    ];
    for (const v of poly) {
        if (v[0] >= r.x0 && v[0] <= r.x1 && v[1] >= r.y0 && v[1] <= r.y1) return true;
    }
    for (const c of corners) {
        if (pointInPolygon(c, poly)) return true;
    }
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (a && b && segmentIntersectsRect(a, b, r.x0, r.y0, r.x1, r.y1)) return true;
    }
    return false;
}

function rectInsidePoly(r: Region, poly: Poly): boolean {
    const corners: Pt[] = [
        [r.x0, r.y0],
        [r.x1, r.y0],
        [r.x1, r.y1],
        [r.x0, r.y1],
    ];
    if (!corners.every((c) => pointInPolygon(c, poly))) return false;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (a && b && segmentIntersectsRect(a, b, r.x0, r.y0, r.x1, r.y1)) return false;
    }
    return true;
}

function classify(r: Region, polys: Poly[]): { status: Region["status"]; owner: number } {
    const hits: number[] = [];
    for (let i = 0; i < polys.length; i += 1) {
        const poly = polys[i];
        if (poly && polyIntersectsRect(r, poly)) hits.push(i);
    }
    if (hits.length === 0) return { status: "outside", owner: -1 };
    if (hits.length === 1) {
        const owner = hits[0] ?? -1;
        const poly = polys[owner];
        if (poly && rectInsidePoly(r, poly)) return { status: "inside", owner };
    }
    return { status: "partial", owner: -1 };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            viewport?: [number, number, number, number];
            polygons?: Poly[];
            maxDepth?: number;
        } | null) ?? {};
    const polys =
        Array.isArray(task.polygons) && task.polygons.length > 0 ? task.polygons : DEFAULT_POLYGONS;
    const maxDepth = Math.max(1, Math.min(3, Math.floor(task.maxDepth ?? 2)));
    const vx0 = task.viewport?.[0] ?? DEFAULT_VIEWPORT[0];
    const vy0 = task.viewport?.[1] ?? DEFAULT_VIEWPORT[1];
    const vx1 = task.viewport?.[2] ?? DEFAULT_VIEWPORT[2];
    const vy1 = task.viewport?.[3] ?? DEFAULT_VIEWPORT[3];

    let nextId = 1;
    const regions: Region[] = [
        { id: 0, x0: vx0, y0: vy0, x1: vx1, y1: vy1, depth: 0, status: "open", owner: -1 },
    ];
    let step = 0;

    const polyNodes: VisualEntity[] = [];
    const polyEdges: VisualEdge[] = [];
    polys.forEach((poly, pi) => {
        poly.forEach(([x, y], vi) => {
            polyNodes.push({
                id: `pv-${pi}-${vi}`,
                type: "node",
                label: "",
                value: [x, y],
                state: "unvisited",
                x: x * SCALE,
                y: -y * SCALE,
                width: 0,
                height: 0,
                metadata: { polygon: pi, vertex: vi },
            });
            const next = (vi + 1) % poly.length;
            polyEdges.push({
                id: `pe-${pi}-${vi}`,
                sourceId: `pv-${pi}-${vi}`,
                targetId: `pv-${pi}-${next}`,
                label: "",
                state: "idle",
                directed: false,
            });
        });
    });

    const regionEntities = (highlight = -1): VisualEntity[] =>
        regions.map((r) => {
            let state: EntityState = "unvisited";
            if (r.status === "inside") state = "sorted";
            else if (r.status === "open") state = "active";
            else if (r.status === "partial") state = "comparing";
            if (r.id === highlight) state = "pivot";
            return {
                id: `region-${r.id}`,
                type: "cell",
                label: r.status === "inside" ? `P${r.owner}` : r.status === "partial" ? "?" : "",
                value: r.status,
                state,
                x: r.x0 * SCALE,
                y: -r.y1 * SCALE,
                width: (r.x1 - r.x0) * SCALE,
                height: (r.y1 - r.y0) * SCALE,
                metadata: {
                    region: r.id,
                    depth: r.depth,
                    status: r.status,
                    owner: r.owner,
                    x0: r.x0,
                    y0: r.y0,
                    x1: r.x1,
                    y1: r.y1,
                },
            };
        });

    const counts = () => {
        let inside = 0;
        let outside = 0;
        let partial = 0;
        let open = 0;
        for (const r of regions) {
            if (r.status === "inside") inside += 1;
            else if (r.status === "outside") outside += 1;
            else if (r.status === "partial") partial += 1;
            else open += 1;
        }
        return { regions: regions.length, inside, outside, partial, open, maxDepth };
    };

    const frame = (line: number, description: string, highlight = -1): VisualFrame => ({
        stepNumber: step,
        entities: [...polyNodes.map((e) => ({ ...e })), ...regionEntities(highlight)],
        edges: polyEdges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: counts(),
    });

    yield frame(0, "Read the polygon list and the viewport rectangle.");
    step += 1;
    yield frame(1, "Start with the whole viewport as one window.");
    step += 1;

    let guard = 0;
    while (guard < 200) {
        guard += 1;
        const index = regions.findIndex((r) => r.status === "open");
        if (index < 0) break;
        const region = regions[index];
        if (!region) break;

        yield frame(
            2,
            `Classify window ${region.id} at depth ${region.depth} against every polygon.`,
            region.id,
        );
        step += 1;

        yield frame(
            3,
            "The window crosses a boundary, so split it into four quadrants.",
            region.id,
        );
        step += 1;

        const mx = (region.x0 + region.x1) / 2;
        const my = (region.y0 + region.y1) / 2;
        const quads: Array<[number, number, number, number]> = [
            [region.x0, region.y0, mx, my],
            [mx, region.y0, region.x1, my],
            [region.x0, my, mx, region.y1],
            [mx, my, region.x1, region.y1],
        ];
        const children: Region[] = quads.map(([x0, y0, x1, y1]) => {
            const probe: Region = {
                id: nextId,
                x0,
                y0,
                x1,
                y1,
                depth: region.depth + 1,
                status: "open",
                owner: -1,
            };
            nextId += 1;
            const result = classify(probe, polys);
            const canSplit = result.status === "partial" && probe.depth < maxDepth;
            return {
                ...probe,
                status: canSplit ? "open" : result.status,
                owner: result.owner,
            };
        });
        regions.splice(index, 1, ...children);

        yield frame(4, "Quadrant results: inside, outside, or still crossing.");
        step += 1;
    }

    const summary = counts();
    yield frame(
        5,
        `Leaves kept: ${summary.inside} filled, ${summary.partial} unresolved at max depth.`,
    );
    step += 1;
    yield frame(6, "The work list now holds only leaves.");
    step += 1;
    yield frame(7, "Done: filled windows cover the visible parts of the polygons.");
}

const module: AlgorithmModule = {
    id: "warnock-area-subdivision",
    name: "Warnock Area Subdivision",
    category: "geometry",
    complexity: { time: "O(leaves · polygons · edges)", space: "O(leaves)" },
    defaultInput: { viewport: DEFAULT_VIEWPORT, polygons: DEFAULT_POLYGONS, maxDepth: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "start: read the polygons and the viewport",
        "put the viewport in a work list of windows",
        "classify a window against every polygon: empty, filled, or crossing",
        "if the window crosses a boundary and is larger than one cell",
        "  split it into four quadrants and classify those",
        "otherwise keep it as a leaf: empty, filled, or unresolved at max depth",
        "repeat until the work list holds only leaves",
        "done: draw the filled leaves and the polygon outlines",
    ],
    education: {
        intuition:
            "Warnock asks a window one question at a time: does any polygon cross it? If nothing does the window is empty; if a single polygon surrounds it the window is filled; otherwise the answer is hidden in the details, so the window is quartered and each piece is asked again. Visibility is resolved only where polygons actually compete.",
        invariants: [
            "Every window in the work list is either a leaf or still crossing a polygon boundary.",
            "A filled leaf lies entirely within its owning polygon.",
            "An empty leaf touches no polygon.",
            "The leaves always tile the original viewport without overlap.",
        ],
        correctness:
            "If a window is crossed by at most one polygon and lies inside it, every point of the window shows that polygon. If no polygon touches it, nothing can be visible there. Only crossing windows hide ambiguity, and splitting them preserves the union of the leaves, so repeated subdivision eventually resolves every pixel or stops at the depth limit.",
        complexityRationale:
            "Each split creates four children and every classification tests the polygons and their edges, so the work is proportional to the number of leaves times polygons times edges. Storage is the leaf list plus the output entities.",
        uses: [
            "Teaching hidden-surface removal in renderers",
            "Region classification in spatial databases",
            "Adaptive quadtree-style rasterization",
        ],
        references: [
            "Warnock, A hidden surface algorithm for computer generated halftone pictures, University of Utah (1969)",
            "Foley, van Dam, Feiner, Hughes, Computer Graphics: Principles and Practice, Chapter 15",
        ],
        workedExample:
            "Two overlapping triangles in an 8 by 8 viewport. The root splits once and most quadrants become empty or filled immediately; only the overlap band keeps splitting until the depth-2 limit marks it unresolved.",
    },
};

export default module;
