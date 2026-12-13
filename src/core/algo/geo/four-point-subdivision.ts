/**
 * four-point-subdivision.ts – Interpolatory four-point curve subdivision.
 *
 * Each edge of a closed control polygon receives one new point computed from
 * its four surrounding vertices:
 *
 *   q = (-p[i-1] + 9 p[i] + 9 p[i+1] - p[i+2]) / 16
 *
 * Original points are kept, so the limit curve interpolates the input. The
 * weights sum to one and reproduce cubic polynomials. Time O(n) per level,
 * Space O(n) for the refined polygon.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [2, 0],
    [6, 1],
    [8, 5],
    [5, 8],
    [1, 7],
    [-1, 3],
];

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function polygonEdges(count: number, closed = true): VisualEdge[] {
    const edges: VisualEdge[] = [];
    const limit = closed ? count : count - 1;
    for (let i = 0; i < limit; i += 1) {
        const j = (i + 1) % count;
        edges.push({
            id: `e-${i}-${j}`,
            sourceId: `p-${i}`,
            targetId: `p-${j}`,
            label: "",
            state: "idle",
            directed: false,
        });
    }
    return edges;
}

function fourPoint(points: Pt[], i: number): Pt {
    const n = points.length;
    const p0 = points[(i - 1 + n) % n] as Pt;
    const p1 = points[i] as Pt;
    const p2 = points[(i + 1) % n] as Pt;
    const p3 = points[(i + 2) % n] as Pt;
    return [
        (-p0[0] + 9 * p1[0] + 9 * p2[0] - p3[0]) / 16,
        (-p0[1] + 9 * p1[1] + 9 * p2[1] - p3[1]) / 16,
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; levels?: number } | null) ?? {};
    let points: Pt[] = (task.points ?? DEFAULT_POINTS).map((p) => [p[0], p[1]] as Pt);
    const levels = Math.max(1, Math.min(4, Math.round(task.levels ?? 3)));
    let step = 0;
    const frame = (
        entities: VisualEntity[],
        edges: VisualEdge[],
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities,
        edges,
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const base = points.map((p, i) => node(`p-${i}`, p, "highlight", String(i)));
    yield frame(base, polygonEdges(points.length), "Start from a closed control polygon.", 0, {
        level: 0,
        points: points.length,
    });

    for (let level = 1; level <= levels; level += 1) {
        const n = points.length;
        const inserted: Pt[] = [];
        for (let i = 0; i < n; i += 1) inserted.push(fourPoint(points, i));
        const allOld = points.map((p, i) => node(`p-${i}`, p, "sorted", `o${i}`));
        const allNew = inserted.map((p, i) => node(`q-${i}`, p, "active", `n${i}`));

        yield frame(
            [...allOld],
            polygonEdges(n),
            `Level ${level}: every edge has two neighbors on each side.`,
            1,
            { level, edges: n },
        );
        yield frame(
            [...allOld, ...allNew],
            polygonEdges(n),
            "Read the two neighbors left and right of each edge.",
            2,
            { level, inserted: inserted.length },
        );
        yield frame(
            [...allOld, ...allNew],
            polygonEdges(n),
            "Insert the weighted point (-1, 9, 9, -1)/16 on each edge.",
            3,
            { level, weights: "-1,9,9,-1 over 16" },
        );
        yield frame(
            [...allOld, ...allNew],
            polygonEdges(n),
            "Keep every original point exactly where it was.",
            4,
            { level, kept: n },
        );

        const refined: Pt[] = [];
        for (let i = 0; i < n; i += 1) {
            refined.push(points[i] as Pt);
            refined.push(inserted[i] as Pt);
        }
        points = refined;
        const refinedNodes = points.map((p, i) => node(`p-${i}`, p, "sorted", String(i)));
        yield frame(
            refinedNodes,
            polygonEdges(points.length),
            `Replace the polygon with its ${points.length}-point refinement.`,
            5,
            { level, points: points.length },
        );
        yield frame(
            refinedNodes,
            polygonEdges(points.length),
            level < levels ? "Repeat the four-point rule at the next level." : "Stop after the requested levels.",
            6,
            { level, points: points.length },
        );
    }

    const finalNodes = points.map((p, i) => node(`p-${i}`, p, "sorted", String(i)));
    yield frame(finalNodes, polygonEdges(points.length), "Done: a smooth interpolating curve through the input.", 7, {
        level: levels,
        points: points.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The four-point scheme refines a polygon by adding one point per edge. The new point is a symmetric weighted average of the edge's endpoints and their outer neighbors, with weights -1, 9, 9, -1 over 16. Because the endpoints get the large positive weights and the original vertices are never moved, the refined curve passes through every input point while becoming smoother at each level.",
        invariants: [
            "Every original vertex remains in the polygon at every level.",
            "The weights of the new point sum to one.",
            "The rule reproduces any cubic polynomial exactly.",
            "The polygon stays closed because neighbors wrap around.",
        ],
        correctness:
            "The mask (-1, 9, 9, -1)/16 has second and third moments matching the cubic interpolant, so applying it to samples of a cubic returns the same cubic. Keeping old vertices interleaved with new ones makes the scheme interpolatory by construction. The subdivision matrix has spectral radius 1 with the constant and linear eigenvectors as the only unit eigenvalues, so repeated refinement converges to a continuous limit curve. The symmetry of the mask gives the same limit regardless of where the polygon starts.",
        complexityRationale:
            "One level visits each of the n edges and does constant work per edge, so time is O(n). The refined polygon has 2n points, so space is O(n). Running L levels on a polygon that doubles each time costs O(n * 2^L) overall.",
        uses: [
            "Smooth curve generation from a coarse outline",
            "Interpolating a terrain or shape boundary without moving measured points",
            "Computer graphics and font outline refinement",
        ],
        references: [
            "Dyn, Levin, and Gregory, A 4-point interpolatory subdivision scheme for curve design, Computer Aided Geometric Design 4 (1987)",
            "Warren and Weimer, Subdivision Methods for Geometric Design, Chapter 2",
        ],
        workedExample:
            "On a square with corners (0,0), (1,0), (1,1), (0,1), the new point on the bottom edge uses left neighbor (0,1), endpoints (0,0) and (1,0), and right neighbor (1,1): q = (-(0,1) + 9(0,0) + 9(1,0) - (1,1))/16 = (8/16, -2/16) = (0.5, -0.125). The new point bulges slightly outside the square, while the original corners stay fixed.",
    },
    id: "four-point-subdivision",
    name: "Four-Point Subdivision",
    category: "geometry",
    complexity: { time: "O(n·2^L)", space: "O(n·2^L)" },
    defaultInput: { points: DEFAULT_POINTS, levels: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a closed control polygon",
        "for each edge between consecutive points",
        "read the two neighbors on each side",
        "insert (-p0 + 9p1 + 9p2 - p3) / 16",
        "keep every original point in place",
        "replace the polygon by the refined one",
        "repeat for the requested number of levels",
        "done: a smooth interpolating curve",
    ],
};

export default module;
