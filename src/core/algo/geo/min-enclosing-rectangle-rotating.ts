/**
 * min-enclosing-rectangle-rotating.ts – Minimum-area enclosing rectangle.
 * Tests every hull-edge orientation (rotating calipers): rotate points by
 * -θ, take the axis-aligned bbox, keep the smallest area. O(n²) brute force
 * over hull edges, O(n) space. Exact on tiny inputs.
 * Layout "point": sites plus best-corner nodes r-j carry true coords.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function nodes(pts: Pt[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return pts.map(([x, y], i) => ({
        id: `p-${i}`,
        type: "node" as const,
        label: `p${i}(${x},${y})`,
        value: [x, y],
        state: states.get(i) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

function cross(o: Pt, a: Pt, b: Pt): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function hull(pts: Pt[]): number[] {
    const idx = pts.map((_, i) => i).sort((a, b) => pts[a][0] - pts[b][0] || pts[a][1] - pts[b][1]);
    const build = (order: number[]): number[] => {
        const h: number[] = [];
        for (const i of order) {
            while (
                h.length >= 2 &&
                cross(
                    pts[h[h.length - 2] as number] as Pt,
                    pts[h[h.length - 1] as number] as Pt,
                    pts[i] as Pt,
                ) <= 0
            )
                h.pop();
            h.push(i);
        }
        return h;
    };
    const lower = build(idx);
    const upper = build([...idx].reverse());
    return [...lower, ...upper.slice(1, upper.length - 1)];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const pts: Pt[] = task.points ?? [
        [0, 0],
        [3, 1],
        [1, 2],
        [4, 3],
        [2, 0],
    ];
    let step = 0;
    if (pts.length < 2) {
        yield {
            stepNumber: step,
            entities: nodes(pts),
            edges: [],
            description:
                pts.length === 0
                    ? "No points – no enclosing rectangle."
                    : "One point – zero-area rectangle.",
            codeLineNumber: 0,
            layout: "point",
            meta: { area: 0, corners: [] },
        };
        return;
    }
    const h = hull(pts);
    yield {
        stepNumber: step,
        entities: nodes(pts),
        edges: [],
        description: `Start from the ${h.length}-edge convex hull of the points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { hullEdges: h.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes(pts),
        edges: [],
        description: `Rotating calipers over ${h.length} hull edges.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { hullEdges: h.length },
    };
    step += 1;
    let best = { area: Infinity, corners: [] as Pt[], edge: -1 };
    for (let e = 0; e < h.length; e += 1) {
        const a = pts[h[e] as number] as Pt;
        const b = pts[h[(e + 1) % h.length] as number] as Pt;
        yield {
            stepNumber: step,
            entities: nodes(pts, new Map([[h[e] as number, "active"], [h[(e + 1) % h.length] as number, "comparing"]])),
            edges: [],
            description: `Align the calipers with hull edge ${e}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { edge: e },
        };
        step += 1;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const cos = Math.cos(-ang);
        const sin = Math.sin(-ang);
        const rot = pts.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as Pt);
        const xs = rot.map((p) => p[0]);
        const ys = rot.map((p) => p[1]);
        const x0 = Math.min(...xs);
        const x1 = Math.max(...xs);
        const y0 = Math.min(...ys);
        const y1 = Math.max(...ys);
        const area = (x1 - x0) * (y1 - y0);
        const c2 = Math.cos(ang);
        const s2 = Math.sin(ang);
        const back = ([x, y]: Pt): Pt => [x * c2 - y * s2, x * s2 + y * c2];
        if (area < best.area - 1e-9)
            best = {
                area,
                corners: [back([x0, y0]), back([x1, y0]), back([x1, y1]), back([x0, y1])],
                edge: e,
            };
        yield {
            stepNumber: step,
            entities: nodes(
                pts,
                new Map([
                    [h[e] as number, "active"],
                    [h[(e + 1) % h.length] as number, "comparing"],
                ]),
            ),
            edges: [],
            description: `Calipers on hull edge ${e}: θ=${((ang * 180) / Math.PI).toFixed(1)}°, bbox area=${area.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { edge: e, area },
        };
        step += 1;
    }
    const corners = best.corners.map(
        ([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as Pt,
    );
    yield {
        stepNumber: step,
        entities: nodes(pts, new Map(pts.map((_, i) => [i, "sorted"] as [number, EntityState]))),
        edges: [],
        description: `Rebuild the rectangle corners at the best angle: [${corners.map(([x, y]) => `${x},${y}`).join("; ")}].`,
        codeLineNumber: 4,
        layout: "point",
        meta: { corners, area: best.area },
    };
    step += 1;
    const entities: VisualEntity[] = [
        ...nodes(pts, new Map(pts.map((_, i) => [i, "sorted"] as [number, EntityState]))),
        ...corners.map(([x, y], i) => ({
            id: `r-${i}`,
            type: "node" as const,
            label: `r${i}`,
            value: [x, y],
            state: "highlight" as EntityState,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index: i, kind: "corner" },
        })),
    ];
    const edges: VisualEdge[] = corners.map((_, i) => ({
        id: `mr-${i}`,
        sourceId: `r-${i}`,
        targetId: `r-${(i + 1) % corners.length}`,
        label: "",
        state: "path",
        directed: false,
    }));
    yield {
        stepNumber: step,
        entities,
        edges,
        description: `Minimum rectangle at hull edge ${best.edge}: area=${best.area.toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { area: best.area, corners: corners.map(([x, y]) => `${x},${y}`) },
    };
}

const module: AlgorithmModule = {
    education: {
        "intuition": "A minimum-area enclosing rectangle must have one side flush with an edge of the convex hull, so only hull edge orientations need testing. Rotating calipers walks those orientations; for each, the points are rotated and the axis-aligned bounding box gives a candidate rectangle, and the smallest area wins.",
        "invariants": [
            "At least one side of an optimal rectangle is collinear with a hull edge.",
            "For a fixed orientation, the axis-aligned bounding box is the smallest rectangle of that orientation.",
            "Each hull edge is evaluated exactly once."
        ],
        "correctness": "Rotating a minimum rectangle until a side first contacts a hull edge leaves the area unchanged, so some optimum has a side along a hull edge. Enumerating all hull edge orientations therefore includes an optimal orientation. For a fixed orientation the tight axis-aligned bounding box is the smallest enclosing rectangle, because any smaller rectangle would cut off an extreme point, so taking the minimum candidate area is exact.",
        "complexityRationale": "The educational version tests every hull edge and scans all points to build its rotated bounding box, costing O(n^2) time with O(n) space for rotated coordinates. A full rotating-calipers implementation advances antipodal edges monotonically and runs in O(n).",
        "uses": [
            "Finding oriented bounding boxes in computer vision",
            "Collision detection with oriented boxes",
            "Minimum bounding rectangle in geographic information systems"
        ],
        "references": [
            "Freeman and Shapira, Determining the Minimum-Area Encasing Rectangle, Communications of the ACM 18 (1975)",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 4"
        ],
        "workedExample": "For points forming a rectangle rotated 30 degrees, the hull has four edge orientations. The bounding box aligned with the true edges has area equal to the rectangle's own area, while other orientations are larger, so the calipers select the flush orientation as optimal."
    },

    id: "min-enclosing-rectangle-rotating",
    name: "Min Enclosing Rectangle (Rotating Calipers)",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [3, 1],
            [1, 2],
            [4, 3],
            [2, 0],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the convex hull of the points",
        "align calipers with each hull edge in turn",
        "measure the bounding box area at every angle",
        "track the edge with the smallest area seen",
        "rebuild the rectangle corners at the best angle",
        "done: corners plus area give the minimum rectangle",
    ],
};

export default module;
