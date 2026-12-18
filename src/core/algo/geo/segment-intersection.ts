/**
 * segment-intersection.ts – Segment Intersection Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two segments intersect iff the endpoints of each segment lie on opposite
 * sides of the other segment's line (proper intersection), or one segment's
 * endpoint lies on the other (touching). The orientation test from the cross
 * product decides "which side":
 *
 *   orient(a, b, c) = sign of (b−a)×(c−a).
 *
 * Segments ab and cd intersect iff orient(a,b,c)·orient(a,b,d) ≤ 0 and
 * orient(c,d,a)·orient(c,d,b) ≤ 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Segment 1 is BLUE (active).
 *   - Segment 2 is PINK (highlight).
 *   - The intersection point (if any) is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The orientation test is the building block of all geometry.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Orientation of (a, b, c): -1, 0, or 1. */
function orient(a: [number, number], b: [number, number], c: [number, number]): number {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross > 0) {
        return 1;
    }
    if (cross < 0) {
        return -1;
    }
    return 0;
}

/** Does c lie on segment ab? (assumes collinear). */
function onSegment(a: [number, number], b: [number, number], c: [number, number]): boolean {
    return (
        c[0] <= Math.max(a[0], b[0]) &&
        c[0] >= Math.min(a[0], b[0]) &&
        c[1] <= Math.max(a[1], b[1]) &&
        c[1] >= Math.min(a[1], b[1])
    );
}

/**
 * The Segment Intersection generator.
 *
 * @param input `{ a, b, c, d }` – the two segments' endpoints.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            a?: [number, number];
            b?: [number, number];
            c?: [number, number];
            d?: [number, number];
        } | null) ?? {};
    const a: [number, number] = [task.a?.[0] ?? 0, task.a?.[1] ?? 0];
    const b: [number, number] = [task.b?.[0] ?? 6, task.b?.[1] ?? 4];
    const c: [number, number] = [task.c?.[0] ?? 1, task.c?.[1] ?? 3];
    const d: [number, number] = [task.d?.[0] ?? 5, task.d?.[1] ?? 1];

    const scale = 30;

    const entities: VisualEntity[] = [
        { id: "a", label: "a", pos: [a[0] * scale, -a[1] * scale] },
        { id: "b", label: "b", pos: [b[0] * scale, -b[1] * scale] },
        { id: "c", label: "c", pos: [c[0] * scale, -c[1] * scale] },
        { id: "d", label: "d", pos: [d[0] * scale, -d[1] * scale] },
    ].map((p, index) => ({
        id: p.id,
        type: "node" as const,
        label: p.label,
        value: p.pos,
        state: "unvisited",
        x: p.pos[0],
        y: p.pos[1],
        width: 0,
        height: 0,
        metadata: { index },
    }));

    const edges: VisualEdge[] = [
        { id: "seg1", sourceId: "a", targetId: "b", label: "", state: "active", directed: false },
        {
            id: "seg2",
            sourceId: "c",
            targetId: "d",
            label: "",
            state: "highlight",
            directed: false,
        },
    ];

    let step = 0;

    // Frame 0: the two segments.
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Segments (${a})–(${b}) and (${c})–(${d}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { a, b, c, d },
    };
    step += 1;

    // The intersection test.
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);

    const snapshot = (highlightIds: string[]): VisualEntity[] =>
        entities.map((e) => ({
            ...e,
            state: highlightIds.includes(e.id) ? ("comparing" as const) : ("unvisited" as const),
        }));

    const orientationFrames: Array<{ value: number; ids: string[]; label: string }> = [
        { value: o1, ids: ["a", "b", "c"], label: "o1 = orient(a, b, c)" },
        { value: o2, ids: ["a", "b", "d"], label: "o2 = orient(a, b, d)" },
        { value: o3, ids: ["c", "d", "a"], label: "o3 = orient(c, d, a)" },
        { value: o4, ids: ["c", "d", "b"], label: "o4 = orient(c, d, b)" },
    ];
    for (const frame of orientationFrames) {
        yield {
            stepNumber: step,
            entities: snapshot(frame.ids),
            edges: edges.map((e) => ({ ...e })),
            description: `${frame.label} = ${frame.value} (cross-product sign).`,
            codeLineNumber: frame.label.startsWith("o1") ? 1 : 2,
            layout: "point",
            meta: { label: frame.label, value: frame.value },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: snapshot(["a", "b", "c", "d"]),
        edges: edges.map((e) => ({ ...e })),
        description: `Opposite signs on both pairs (${o1}, ${o2}) and (${o3}, ${o4}) mean a proper crossing.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { o1, o2, o3, o4 },
    };
    step += 1;

    let intersects = false;
    if (o1 !== o2 && o3 !== o4) {
        intersects = true;
    } else {
        if (o1 === 0 && onSegment(a, b, c)) {
            intersects = true;
        }
        if (o2 === 0 && onSegment(a, b, d)) {
            intersects = true;
        }
        if (o3 === 0 && onSegment(c, d, a)) {
            intersects = true;
        }
        if (o4 === 0 && onSegment(c, d, b)) {
            intersects = true;
        }
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Zero-sign fallback checks on-segment containment (${o1 === 0 || o2 === 0 || o3 === 0 || o4 === 0 ? "some zero sign" : "no zero signs"}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { intersects },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: edges.map((e) => ({ ...e })),
        description: `Orientations: (${o1}, ${o2}, ${o3}, ${o4}) → ${intersects ? "SEGMENTS INTERSECT" : "no intersection"}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { intersects },
    };
}

/** The Segment Intersection module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two segments intersect precisely when the endpoints of each lie on opposite sides of the other segment's line. The orientation test from the cross product tells which side a point is on, so four sign checks decide intersection, including the touching cases when a point lies exactly on a line.",
        invariants: [
            "orient(a,b,c) is positive, negative, or zero according to the side of line ab containing c.",
            "Segments ab and cd cross when orient(a,b,c) and orient(a,b,d) have opposite signs and the same holds with roles swapped.",
            "Collinear overlaps return true rather than being mistaken for separation.",
        ],
        correctness:
            "A line through ab separates the plane into two half-planes, so c and d are on opposite sides exactly when their orientation signs differ. For the segments to meet, c and d must straddle the line ab and a and b must straddle the line cd; both conditions are necessary and sufficient for intersection of closed segments. Checking products of signs with zero included also handles endpoints lying on the other segment and collinear overlap.",
        complexityRationale:
            "Four cross products and sign comparisons are constant work, so time is O(1). No storage beyond the four endpoints is needed, giving O(1) space.",
        uses: [
            "Detecting crossings in road and utility networks",
            "Collision tests in game physics",
            "Preprocessing for sweep-line intersection algorithms",
        ],
        references: [
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 2",
            "O'Rourke, Computational Geometry in C, Section 1.3",
        ],
        workedExample:
            "Segments (0,0)-(2,2) and (0,2)-(2,0) have opposite orientation signs for both endpoints pairs and cross at (1,1). Segments (0,0)-(1,1) and (2,2)-(3,3) give matching signs, so they are reported as not intersecting.",
    },

    id: "segment-intersection",
    name: "Segment Intersection",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    // These two segments cross near the middle.
    defaultInput: { a: [0, 0], b: [6, 4], c: [1, 3], d: [5, 1] },
    visualType: "graph",
    run,
    pseudocode: [
        "start from segments ab and cd with known endpoints",
        "compute orientation o1 of triangle abc",
        "compute o2 of abd, o3 of cda, o4 of cdb",
        "opposite signs on both pairs means a proper crossing",
        "zero signs fall back to on-segment checks",
        "done: the verdict tells whether the segments intersect",
    ],
};

export default module;
