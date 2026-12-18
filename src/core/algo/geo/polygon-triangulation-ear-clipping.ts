/**
 * polygon-triangulation-ear-clipping.ts – Ear clipping triangulation.
 * Repeatedly finds an "ear" (convex vertex whose triangle holds no other
 * vertex) and clips it until one triangle remains. O(n^2) time, O(n) space.
 * Layout "point": vertices carry true coords; diagonals are frame edges.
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

function cross(o: Pt, a: Pt, b: Pt): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function inTri(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
    const d1 = cross(p, a, b);
    const d2 = cross(p, b, c);
    const d3 = cross(p, c, a);
    return (d1 > 1e-9 && d2 > 1e-9 && d3 > 1e-9) || (d1 < -1e-9 && d2 < -1e-9 && d3 < -1e-9);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const pts: Pt[] = task.points ?? [
        [0, 0],
        [4, 0],
        [4, 3],
        [2, 2],
        [0, 3],
    ];
    let step = 0;
    if (pts.length < 3) {
        yield {
            stepNumber: step,
            entities: nodes(pts),
            edges: [],
            description: "Fewer than 3 vertices – no polygon to triangulate.",
            codeLineNumber: 0,
            layout: "point",
            meta: { triangles: [] },
        };
        return;
    }
    const boundary = (extra: VisualEdge[] = []): VisualEdge[] => {
        const e: VisualEdge[] = pts.map((_, i) => ({
            id: `b-${i}`,
            sourceId: `p-${i}`,
            targetId: `p-${(i + 1) % pts.length}`,
            label: "",
            state: "idle",
            directed: false,
        }));
        return [...e, ...extra];
    };
    yield {
        stepNumber: step,
        entities: nodes(pts),
        edges: boundary(),
        description: `Ear clipping on a ${pts.length}-gon – scanning for ears.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: pts.length },
    };
    step += 1;
    const alive = pts.map((_, i) => i);
    const diag: VisualEdge[] = [];
    const found: Array<[number, number, number]> = [];
    let signed = 0;
    for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i] as Pt;
        const q = pts[(i + 1) % pts.length] as Pt;
        signed += p[0] * q[1] - q[0] * p[1];
    }
    const orientation = signed < 0 ? -1 : 1;
    let guard = 0;
    while (alive.length > 3 && guard < pts.length) {
        guard += 1;
        yield {
            stepNumber: step,
            entities: nodes(pts, new Map(alive.map((i) => [i, "active"] as [number, EntityState]))),
            edges: boundary([...diag]),
            description: `Scan the ${alive.length}-vertex ring for a convex ear with no intruders.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { alive: [...alive] },
        };
        step += 1;
        let clipped = false;
        for (let k = 0; k < alive.length; k += 1) {
            const prev = alive[(k - 1 + alive.length) % alive.length] as number;
            const cur = alive[k] as number;
            const next = alive[(k + 1) % alive.length] as number;
            const a = pts[prev] as Pt;
            const b = pts[cur] as Pt;
            const c = pts[next] as Pt;
            if (orientation * cross(a, b, c) <= 1e-9) continue;
            const clean = alive.every(
                (m) => m === prev || m === cur || m === next || !inTri(pts[m] as Pt, a, b, c),
            );
            if (!clean) continue;
            found.push([prev, cur, next]);
            alive.splice(k, 1);
            diag.push({
                id: `d-${prev}-${next}`,
                sourceId: `p-${prev}`,
                targetId: `p-${next}`,
                label: "",
                state: "path",
                directed: false,
            });
            yield {
                stepNumber: step,
                entities: nodes(
                    pts,
                    new Map([
                        [cur, "swapped"],
                        [prev, "sorted"],
                        [next, "sorted"],
                    ]),
                ),
                edges: boundary([...diag]),
                description: `Clip the ear (${prev}, ${cur}, ${next}) into the triangle list.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { ear: [prev, cur, next] },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: nodes(
                    pts,
                    new Map([
                        [cur, "swapped"],
                        [prev, "sorted"],
                        [next, "sorted"],
                    ]),
                ),
                edges: boundary([...diag]),
                description: `Clipped ear (${prev}, ${cur}, ${next}) – diagonal ${prev}–${next} added.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { ear: [prev, cur, next] },
            };
            step += 1;
            clipped = true;
            break;
        }
        if (!clipped) break;
    }
    found.push([alive[0] as number, alive[1] as number, alive[2] as number]);
    const all = new Map<number, EntityState>(pts.map((_, i) => [i, "sorted"]));
    yield {
        stepNumber: step,
        entities: nodes(pts, all),
        edges: boundary([...diag]),
        description: `Triangulation complete: ${found.length} triangles.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { triangles: found.map((t) => t.join(",")) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Ear clipping triangulates a simple polygon by repeatedly finding an ear, a convex vertex whose triangle with its two neighbors contains no other polygon vertex, and cutting it off. Removing ears one by one reduces the polygon until a single triangle remains.",
        invariants: [
            "A clipped vertex is convex and its ear triangle is empty of other vertices.",
            "Removing an ear preserves a simple polygon with one fewer vertex.",
            "The collected ears plus the final triangle form a valid triangulation with n-2 triangles.",
        ],
        correctness:
            "Every simple polygon has at least two ears by the two-ears theorem, so progress is always possible. The diagonal of an ear lies inside the polygon and separates the ear from the rest, so clipping it does not disturb the remaining polygon. By induction the recursively triangulated remainder plus the ear gives a triangulation of the original polygon into exactly n-2 triangles with non-crossing diagonals.",
        complexityRationale:
            "Finding and testing each ear scans the remaining vertices, costing O(n) per removed vertex and O(n^2) total time. The vertex list and diagonal list use O(n) space.",
        uses: [
            "Triangulating polygon meshes for rendering",
            "Preparing polygons for finite element analysis",
            "Converting map shapes into triangle meshes",
        ],
        references: [
            "O'Rourke, Computational Geometry in C, Chapter 5",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 3",
        ],
        workedExample:
            "For a convex pentagon, every vertex is an ear, so clipping any four of them leaves one triangle and produces three triangles in total. For a polygon with an inward notch, the reflex vertex at the notch is not an ear until nearby ears have been removed.",
    },

    id: "polygon-triangulation-ear-clipping",
    name: "Polygon Triangulation (Ear Clipping)",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [4, 3],
            [2, 2],
            [0, 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the polygon vertex ring",
        "scan the ring for a convex ear with no intruders",
        "clip the ear into the triangle list",
        "link its neighbors with a new diagonal",
        "done: the triangles exactly tile the polygon",
    ],
};

export default module;
