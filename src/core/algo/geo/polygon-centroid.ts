/**
 * polygon-centroid.ts – Polygon centroid via the shoelace formula.
 * Accumulates signed cross terms over edges; area = Σcross/2 and
 * centroid = Σ((a+b)·cross) / (6·area). O(n) time, O(1) extra space.
 * Layout "point": vertices plus centroid node c-0 carry true coords.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function nodes(pts: Pt[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return pts.map(([x, y], i) => ({
        id: `p-${i}`,
        type: "node" as const,
        label: `v${i}(${x},${y})`,
        value: [x, y],
        state: states.get(i) ?? "unvisited",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const pts: Pt[] = task.points ?? [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
    ];
    let step = 0;
    if (pts.length < 3) {
        yield {
            stepNumber: step,
            entities: nodes(pts),
            edges: [],
            description: "Fewer than 3 vertices – no polygon area or centroid.",
            codeLineNumber: 0,
            layout: "point",
            meta: { area: 0, centroid: "none" },
        };
        return;
    }
    const edges: VisualEdge[] = pts.map((_, i) => ({
        id: `b-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % pts.length}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    yield {
        stepNumber: step,
        entities: nodes(pts),
        edges,
        description: `Start from polygon vertices in order.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: pts.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes(pts),
        edges,
        description: `Shoelace: accumulating cross terms over ${pts.length} edges.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { edges: pts.length },
    };
    step += 1;
    let cross2 = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i] as Pt;
        const b = pts[(i + 1) % pts.length] as Pt;
        const cr = a[0] * b[1] - b[0] * a[1];
        cross2 += cr;
        cx += (a[0] + b[0]) * cr;
        cy += (a[1] + b[1]) * cr;
        yield {
            stepNumber: step,
            entities: nodes(
                pts,
                new Map([
                    [i, "active"],
                    [(i + 1) % pts.length, "comparing"],
                ]),
            ),
            edges,
            description: `Weight midpoint of edge ${i} by its cross term ${cr}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { edge: i, cross: cr, cx, cy },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: nodes(
                pts,
                new Map([
                    [i, "active"],
                    [(i + 1) % pts.length, "comparing"],
                ]),
            ),
            edges,
            description: `Edge ${i}→${(i + 1) % pts.length}: cross=${cr}, running Σ=${cross2}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { edge: i, cross: cr },
        };
        step += 1;
    }
    const area = cross2 / 2;
    const centroid: Pt =
        area === 0
            ? [
                  pts.reduce((sum, p) => sum + p[0], 0) / pts.length,
                  pts.reduce((sum, p) => sum + p[1], 0) / pts.length,
              ]
            : [cx / (6 * area), cy / (6 * area)];
    const done: VisualEntity[] = [
        ...nodes(pts, new Map(pts.map((_, i) => [i, "sorted"] as [number, EntityState]))),
        {
            id: "c-0",
            type: "node" as const,
            label: `C(${centroid[0]},${centroid[1]})`,
            value: centroid,
            state: "highlight",
            x: centroid[0],
            y: centroid[1],
            width: 0,
            height: 0,
            metadata: { kind: "centroid" },
        },
    ];
    yield {
        stepNumber: step,
        entities: done,
        edges,
        description: `Area=${area}, centroid=(${centroid[0]}, ${centroid[1]}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { area, centroid },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A polygon's center of mass can be computed from its vertices by the same cross-product terms used in the shoelace formula. Each edge contributes a signed cross term, and weighting the vertex sums by that term gives the centroid coordinates after dividing by six times the area.",
        invariants: [
            "The cross term for edge (a,b) is a.x*b.y - b.x*a.y.",
            "The shoelace area is half the sum of cross terms.",
            "The centroid coordinates are sums of (a + b) times the cross term divided by six times the area.",
        ],
        correctness:
            "Decomposing the polygon into oriented triangles with one vertex at the origin, each triangle's area is its cross term over two and its centroid is the average of its three vertices. Weighting each triangle centroid by its signed area and summing, then dividing by the total signed area, yields the standard centroid formulas. The origin cancels from the weighted average, so the result depends only on the given vertices.",
        complexityRationale:
            "Each edge contributes one cross term and two coordinate updates, so time is O(n). Only running sums are stored, giving O(1) auxiliary space.",
        uses: [
            "Finding the center of mass of polygon shapes in physics",
            "Placing labels at polygon centroids in maps",
            "Computing shape features in computer vision",
        ],
        references: [
            "O'Rourke, Computational Geometry in C, Section 2.1",
            "Weisstein, Polygon Centroid, MathWorld",
        ],
        workedExample:
            "For the triangle (0,0), (4,0), (0,3), only the edge (4,0)-(0,3) has cross term 12, so area = 6. The x numerator is (4+0)*12 = 48 and the y numerator is (0+3)*12 = 36, giving centroid (48/36, 36/36) = (1.33, 1), which matches the average of the three vertices.",
    },

    id: "polygon-centroid",
    name: "Polygon Centroid",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [4, 3],
            [0, 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from polygon vertices in order",
        "accumulate edge cross terms into the doubled area",
        "weight each edge midpoint by its cross term",
        "divide the weighted sum by six times the area",
        "done: area plus centroid balance the polygon",
    ],
};

export default module;
