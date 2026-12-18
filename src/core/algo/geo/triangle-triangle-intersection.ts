/**
 * triangle-triangle-intersection.ts – Decide whether two 2D triangles overlap.
 *
 * Two closed triangles intersect when an edge of one crosses an edge of the
 * other, or when one triangle contains a vertex of the other. The module tests
 * the nine edge pairs with orientation predicates, then falls back to the three
 * containment probes per triangle.
 *
 * Time: O(1) (nine edge pairs). Space: O(1).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];
type Tri = [Pt, Pt, Pt];

const EPS = 1e-9;

function cross(o: Pt, a: Pt, b: Pt): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function onSegment(p: Pt, q: Pt, r: Pt): boolean {
    return (
        Math.min(p[0], r[0]) - EPS <= q[0] &&
        q[0] <= Math.max(p[0], r[0]) + EPS &&
        Math.min(p[1], r[1]) - EPS <= q[1] &&
        q[1] <= Math.max(p[1], r[1]) + EPS
    );
}

/** Closed-segment intersection, including collinear overlap and endpoints. */
function segmentsIntersect(p1: Pt, p2: Pt, q1: Pt, q2: Pt): boolean {
    const d1 = cross(q1, q2, p1);
    const d2 = cross(q1, q2, p2);
    const d3 = cross(p1, p2, q1);
    const d4 = cross(p1, p2, q2);
    if (
        ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
        ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))
    ) {
        return true;
    }
    if (Math.abs(d1) <= EPS && onSegment(q1, p1, q2)) return true;
    if (Math.abs(d2) <= EPS && onSegment(q1, p2, q2)) return true;
    if (Math.abs(d3) <= EPS && onSegment(p1, q1, p2)) return true;
    if (Math.abs(d4) <= EPS && onSegment(p1, q2, p2)) return true;
    return false;
}

function pointInTriangle(p: Pt, tri: Tri): boolean {
    const area = cross(tri[0], tri[1], tri[2]);
    if (Math.abs(area) <= EPS) {
        // Degenerate triangle: containment means lying on one of its edges.
        return (
            (onSegment(tri[0], p, tri[1]) && Math.abs(cross(tri[0], tri[1], p)) <= EPS) ||
            (onSegment(tri[1], p, tri[2]) && Math.abs(cross(tri[1], tri[2], p)) <= EPS) ||
            (onSegment(tri[2], p, tri[0]) && Math.abs(cross(tri[2], tri[0], p)) <= EPS)
        );
    }
    const d0 = cross(tri[0], tri[1], p);
    const d1 = cross(tri[1], tri[2], p);
    const d2 = cross(tri[2], tri[0], p);
    const hasNeg = d0 < -EPS || d1 < -EPS || d2 < -EPS;
    const hasPos = d0 > EPS || d1 > EPS || d2 > EPS;
    return !(hasNeg && hasPos);
}

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: Tri; b?: Tri } | null) ?? {};
    const pt = (p: Pt | undefined): Pt => [p?.[0] ?? 0, p?.[1] ?? 0];
    const a: Tri = task.a
        ? [pt(task.a[0]), pt(task.a[1]), pt(task.a[2])]
        : [
              [0, 0],
              [6, 0],
              [2, 5],
          ];
    const b: Tri = task.b
        ? [pt(task.b[0]), pt(task.b[1]), pt(task.b[2])]
        : [
              [3, -1],
              [8, 3],
              [4, 6],
          ];

    let step = 0;
    const baseEntities = (activeA: number, activeB: number): VisualEntity[] => [
        ...a.map((p, i) => node(`a-${i}`, p, i === activeA ? "active" : "idle", `A${i}`)),
        ...b.map((p, i) => node(`b-${i}`, p, i === activeB ? "comparing" : "idle", `B${i}`)),
    ];
    const baseEdges = (activeA: number, activeB: number) => {
        const edges = [];
        for (let i = 0; i < 3; i += 1) {
            edges.push({
                id: `ea-${i}`,
                sourceId: `a-${i}`,
                targetId: `a-${(i + 1) % 3}`,
                label: "",
                state: i === activeA ? ("active" as const) : ("idle" as const),
                directed: false,
            });
            edges.push({
                id: `eb-${i}`,
                sourceId: `b-${i}`,
                targetId: `b-${(i + 1) % 3}`,
                label: "",
                state: i === activeB ? ("comparing" as const) : ("idle" as const),
                directed: false,
            });
        }
        return edges;
    };

    const emit = (
        codeLineNumber: number,
        description: string,
        activeA = -1,
        activeB = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: baseEntities(activeA, activeB),
            edges: baseEdges(activeA, activeB),
            description,
            codeLineNumber,
            layout: "point",
            meta: { intersects: false, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(0, "Two triangles A and B, each given by three vertices.");
    let intersects = false;

    for (let i = 0; i < 3; i += 1) {
        yield emit(1, `Take edge A${i}A${(i + 1) % 3} of the first triangle.`, i, -1);
        for (let j = 0; j < 3; j += 1) {
            yield emit(2, `Compare with edge B${j}B${(j + 1) % 3}.`, i, j);
            const p1 = a[i] as Pt;
            const p2 = a[(i + 1) % 3] as Pt;
            const q1 = b[j] as Pt;
            const q2 = b[(j + 1) % 3] as Pt;
            const hit = segmentsIntersect(p1, p2, q1, q2);
            yield emit(
                3,
                `Orientation tests for A${i}A${(i + 1) % 3} against B${j}B${(j + 1) % 3}: ${hit ? "they cross" : "no crossing"}.`,
                i,
                j,
                { lastPairCrossed: hit },
            );
            if (hit) intersects = true;
            yield emit(
                4,
                hit
                    ? "Segments cross, so record an intersection."
                    : "No crossing, so record nothing for this pair.",
                i,
                j,
                { intersects },
            );
        }
    }

    for (let i = 0; i < 3; i += 1) {
        const insideA = pointInTriangle(a[i] as Pt, b);
        if (insideA) intersects = true;
        yield emit(5, `Check whether B contains A${i}: ${insideA ? "yes" : "no"}.`, i, -1, {
            containment: insideA,
            intersects,
        });
        const insideB = pointInTriangle(b[i] as Pt, a);
        if (insideB) intersects = true;
        yield emit(5, `Check whether A contains B${i}: ${insideB ? "yes" : "no"}.`, -1, i, {
            containment: insideB,
            intersects,
        });
    }

    yield emit(6, `Done: the triangles ${intersects ? "intersect" : "are disjoint"}.`, -1, -1, {
        intersects,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two filled triangles can only overlap in two ways: their boundaries cross somewhere, or one lies wholly inside the other. Testing every pair of edges catches the first case, and testing whether either triangle holds a vertex of the other catches the second.",
        invariants: [
            "A segment pair is reported as crossing only when the orientation tests place the endpoints on opposite sides of each other's line, or when they are collinear and overlap.",
            "A point is inside a triangle only when its three edge orientations do not mix strictly positive and strictly negative signs.",
            "If any edge pair crosses or any vertex is contained, the two closed triangles share at least one point.",
        ],
        correctness:
            "Assume the triangles share a point p. If p lies on both boundaries, some edge pair intersects. If p is interior to one triangle, then either the other triangle's boundary crosses the first (caught by the edge tests) or the whole other triangle lies inside, in which case its vertices are inside as well (caught by containment). Conversely, an edge crossing or a contained vertex is itself a shared point, so each positive test is sound. The three vertex probes per triangle suffice because a convex triangle is inside another exactly when all of its vertices are.",
        complexityRationale:
            "There are nine edge pairs and six vertex probes, each doing a constant number of arithmetic operations, so both time and space are O(1).",
        uses: [
            "Broad-phase and narrow-phase collision detection in games",
            "Triangle mesh intersection and boolean operations",
            "Clipping in 2D graphics and CAD",
        ],
        references: [
            "O'Rourke, Computational Geometry in C, Cambridge University Press",
            "Ericson, Real-Time Collision Detection, Morgan Kaufmann",
        ],
        workedExample:
            "Triangle A = (0,0), (6,0), (2,5) and B = (3,-1), (8,3), (4,6). Edge A0A1 lies on y = 0 and edge B0B1 runs from (3,-1) to (8,3), crossing it at roughly (4.25, 0). The edge test fires and the algorithm reports an intersection before any containment probe.",
    },
    id: "triangle-triangle-intersection",
    name: "Triangle–Triangle Intersection",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        a: [
            [0, 0],
            [6, 0],
            [2, 5],
        ],
        b: [
            [3, -1],
            [8, 3],
            [4, 6],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with two triangles, each given by three vertices",
        "for every edge of the first triangle",
        "  for every edge of the second triangle",
        "    run orientation tests on the two segments",
        "    if the segments cross, record an intersection",
        "then test whether either triangle contains a vertex of the other",
        "done: report an intersection if any test succeeded",
    ],
};

export default module;
