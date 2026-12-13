/**
 * rectangular-partition.ts – Partition an orthogonal polygon into rectangles.
 *
 * Sweep the distinct x-coordinates of the vertices. Inside one vertical slab
 * the polygon's cross-section never changes, so intersecting the slab midline
 * with the horizontal edges and pairing the sorted heights gives the inside
 * intervals. Each interval extruded across the slab is a rectangle, and the
 * rectangles tile the polygon exactly.
 *
 * Complexity: time O(slabs · edges), space O(rectangles).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const SCALE = 40;

const DEFAULT_POLYGON: Pt[] = [
    [0, 0],
    [6, 0],
    [6, 6],
    [4, 6],
    [4, 2],
    [2, 2],
    [2, 6],
    [0, 6],
];

interface Rect {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

function polygonArea(poly: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { polygon?: Pt[] } | null) ?? {};
    const polygon = Array.isArray(task.polygon) && task.polygon.length >= 4 ? task.polygon : DEFAULT_POLYGON;

    const xs = [...new Set(polygon.map((p) => p[0]))].sort((a, b) => a - b);
    const minY = Math.min(...polygon.map((p) => p[1]));
    const maxY = Math.max(...polygon.map((p) => p[1]));

    let step = 0;
    const rects: Rect[] = [];

    const polyNodes: VisualEntity[] = polygon.map(([x, y], i) => ({
        id: `pv-${i}`,
        type: "node",
        label: String(i),
        value: [x, y],
        state: "unvisited",
        x: x * SCALE,
        y: -y * SCALE,
        width: 0,
        height: 0,
        metadata: { vertex: i, x, y },
    }));
    const polyEdges: VisualEdge[] = polygon.map((_, i) => ({
        id: `pe-${i}`,
        sourceId: `pv-${i}`,
        targetId: `pv-${(i + 1) % polygon.length}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const rectEntities = (): VisualEntity[] =>
        rects.map((r, i) => ({
            id: `rect-${i}`,
            type: "cell",
            label: "",
            value: (r.x1 - r.x0) * (r.y1 - r.y0),
            state: "sorted" as EntityState,
            x: r.x0 * SCALE,
            y: -r.y1 * SCALE,
            width: (r.x1 - r.x0) * SCALE,
            height: (r.y1 - r.y0) * SCALE,
            metadata: { index: i, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 },
        }));

    const base = (): VisualEntity[] => [...polyNodes.map((e) => ({ ...e })), ...rectEntities()];
    const baseEdges = (): VisualEdge[] => polyEdges.map((e) => ({ ...e }));
    const meta = (extra: Record<string, number | number[] | string> = {}) => ({
        rectangles: rects.length,
        area: rects.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: base(),
        edges: baseEdges(),
        description: "An orthogonal polygon with axis-aligned edges.",
        codeLineNumber: 0,
        layout: "point",
        meta: meta({ polygonArea: polygonArea(polygon) }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: base(),
        edges: baseEdges(),
        description: `Distinct x-coordinates: ${xs.join(", ")}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: meta({ xs }),
    };
    step += 1;

    for (let k = 0; k + 1 < xs.length; k += 1) {
        const left = xs[k]!;
        const right = xs[k + 1]!;
        const xm = (left + right) / 2;

        const slab: VisualEntity = {
            id: `slab-${k}`,
            type: "cell",
            label: "",
            value: right - left,
            state: "comparing",
            x: left * SCALE,
            y: -maxY * SCALE,
            width: (right - left) * SCALE,
            height: (maxY - minY) * SCALE,
            metadata: { slab: k, left, right },
        };

        yield {
            stepNumber: step,
            entities: [...base(), slab],
            edges: baseEdges(),
            description: `Slab ${k}: x from ${left} to ${right}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: meta({ slab: k }),
        };
        step += 1;

        const crossings: number[] = [];
        for (let i = 0; i < polygon.length; i += 1) {
            const a = polygon[i]!;
            const b = polygon[(i + 1) % polygon.length]!;
            if (a[1] === b[1] && xm > Math.min(a[0], b[0]) && xm < Math.max(a[0], b[0])) {
                crossings.push(a[1]);
            }
        }
        crossings.sort((p, q) => p - q);

        const crossNodes: VisualEntity[] = crossings.map((y, m) => ({
            id: `cross-${k}-${m}`,
            type: "node",
            label: String(y),
            value: [xm, y],
            state: "active",
            x: xm * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { slab: k, height: y },
        }));

        yield {
            stepNumber: step,
            entities: [...base(), slab, ...crossNodes],
            edges: baseEdges(),
            description: `Midline crosses the polygon at y = ${crossings.join(", ")}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: meta({ slab: k, crossings }),
        };
        step += 1;

        const intervals: Array<[number, number]> = [];
        for (let m = 0; m + 1 < crossings.length; m += 2) {
            intervals.push([crossings[m]!, crossings[m + 1]!]);
        }

        const intervalCells: VisualEntity[] = intervals.map(([y0, y1], m) => ({
            id: `interval-${k}-${m}`,
            type: "cell",
            label: "",
            value: y1 - y0,
            state: "active",
            x: left * SCALE,
            y: -y1 * SCALE,
            width: (right - left) * SCALE,
            height: (y1 - y0) * SCALE,
            metadata: { slab: k, interval: m, y0, y1 },
        }));

        yield {
            stepNumber: step,
            entities: [...base(), ...intervalCells],
            edges: baseEdges(),
            description: `Pair the heights: ${intervals.map(([a, b]) => `[${a}, ${b}]`).join(" ") || "none"}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: meta({ slab: k, intervals: intervals.flat() }),
        };
        step += 1;

        for (const [y0, y1] of intervals) rects.push({ x0: left, y0, x1: right, y1 });

        yield {
            stepNumber: step,
            entities: base(),
            edges: baseEdges(),
            description: `Emit ${intervals.length} rectangle(s) across slab ${k}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: meta({ slab: k }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: base(),
        edges: baseEdges(),
        description: "All slabs processed.",
        codeLineNumber: 6,
        layout: "point",
        meta: meta({ polygonArea: polygonArea(polygon) }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: base(),
        edges: baseEdges(),
        description: `Done: ${rects.length} rectangles tile the polygon with total area ${meta().area}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: meta({ polygonArea: polygonArea(polygon), totalArea: meta().area }),
    };
}

const module: AlgorithmModule = {
    id: "rectangular-partition",
    name: "Rectangular Partition",
    category: "geometry",
    complexity: { time: "O(slabs · edges)", space: "O(rectangles)" },
    defaultInput: { polygon: DEFAULT_POLYGON },
    visualType: "point",
    run,
    pseudocode: [
        "start: read an orthogonal polygon",
        "collect the distinct x-coordinates of its vertices",
        "for each vertical slab between consecutive x-coordinates",
        "  intersect the slab's midline with every horizontal edge",
        "  sort the crossing heights and pair them into inside intervals",
        "  emit one rectangle per interval across the slab",
        "end for (continue with the next item)",
        "done: the rectangles tile the polygon exactly",
    ],
    education: {
        intuition:
            "Between two consecutive vertex x-coordinates nothing enters or leaves the polygon horizontally, so the cross-section is constant. Cutting there and pairing the crossing heights turns the polygon into a stack of rectangles. This is the vertical decomposition specialized to axis-aligned edges.",
        invariants: [
            "Inside a slab the polygon cross-section is the same at every x.",
            "Crossing heights alternate between entering and leaving the polygon.",
            "Every rectangle lies inside the polygon.",
        ],
        correctness:
            "A vertical line strictly inside a slab meets the polygon boundary at the same heights throughout the slab. Sorted crossings alternate in and out by the even-odd rule, so each paired interval is exactly the inside of the polygon across that slab. The slabs cover the polygon's x-extent and their rectangles are disjoint, so together they tile it.",
        complexityRationale:
            "There are O(vertices) slabs and each tests O(edges) edges, giving O(slabs · edges) time. The output rectangles are the only significant storage.",
        uses: [
            "Preparing polygons for texture mapping or meshing",
            "Rectangle decomposition in floorplanning and VLSI",
            "Accelerating point location inside orthogonal regions",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 3",
            "O'Rourke, Computational Geometry in C, orthogonal decomposition",
        ],
        workedExample:
            "The U-shaped polygon with x coordinates 0, 2, 4, 6 yields slabs whose intervals are [0,6], [0,2], [0,6], producing rectangles of areas 12, 4, and 12 for a total of 28.",
    },
};

export default module;
