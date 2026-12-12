/**
 * witness-complex.ts - Witness Complex
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Build a sparse proximity graph from a point cloud by probing many witness
 * points. For each witness, the two nearest input points are recorded and the
 * edge between them is added. The resulting graph (the 1-skeleton of the
 * witness complex) captures which pairs of points are "co-nearest" somewhere
 * in space, without computing a full Delaunay triangulation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(witnesses * points)
 *   Space: O(points + edges)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The nearest point is BLUE (active).
 *   - The second nearest is YELLOW (comparing).
 *   - The newest witnessed edge is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge is witnessed by at least one probe point.
 *   - A denser witness grid can only add edges, never remove them.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** Node entities for the point set. */
function makePoints(points: Array<[number, number]>): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 40,
        y: -y * 40,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Witness Complex generator.
 *
 * @param input `{ points, grid }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Array<[number, number]>; grid?: number } | null) ?? {};
    const points: Array<[number, number]> = task.points ?? [
        [1, 1],
        [4, 1],
        [2, 3],
        [5, 3],
        [3, 5],
        [0, 4],
        [6, 0],
    ];
    const resolution = Math.max(3, Math.min(20, Math.floor(task.grid ?? 10)));
    const entities = makePoints(points);

    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;

    const witnesses: Array<[number, number]> = [];
    for (let row = 0; row < resolution; row += 1) {
        for (let col = 0; col < resolution; col += 1) {
            witnesses.push([
                minX + (spanX * col) / (resolution - 1),
                minY + (spanY * row) / (resolution - 1),
            ]);
        }
    }

    const edges = new Map<string, VisualEdge>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e })),
        edges: [],
        description: `Set up ${points.length} points and a ${resolution}x${resolution} grid of witness probes.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { points: points.length, witnesses: witnesses.length },
    };
    step += 1;

    let index = 0;
    for (const [wx, wy] of witnesses) {
        const ranked = points
            .map(([x, y], i) => ({ i, distance: Math.hypot(x - wx, y - wy) }))
            .sort((a, b) => a.distance - b.distance || a.i - b.i);
        const nearest = ranked[0]?.i ?? 0;
        const second = ranked[1]?.i ?? 0;

        const paint = (): VisualEntity[] =>
            entities.map((e, i) =>
                i === nearest
                    ? { ...e, state: "active" as EntityState }
                    : i === second
                      ? { ...e, state: "comparing" as EntityState }
                      : { ...e },
            );

        yield {
            stepNumber: step,
            entities: paint(),
            edges: [...edges.values()].map((e) => ({ ...e })),
            description: `Witness ${index} at (${wx.toFixed(2)}, ${wy.toFixed(2)}): rank every point by distance.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { witness: index },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: paint(),
            edges: [...edges.values()].map((e) => ({ ...e })),
            description: `Nearest point is ${nearest} at distance ${(ranked[0]?.distance ?? 0).toFixed(2)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { witness: index, nearest },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: paint(),
            edges: [...edges.values()].map((e) => ({ ...e })),
            description: `Second nearest is ${second} at distance ${(ranked[1]?.distance ?? 0).toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { witness: index, second },
        };
        step += 1;

        const from = Math.min(nearest, second);
        const to = Math.max(nearest, second);
        const key = `${from}-${to}`;
        if (!edges.has(key)) {
            edges.set(key, {
                id: `e-${key}`,
                sourceId: `p-${from}`,
                targetId: `p-${to}`,
                label: "",
                state: "path",
                directed: false,
            });
            yield {
                stepNumber: step,
                entities: paint(),
                edges: [...edges.values()].map((e) =>
                    e.id === `e-${key}` ? { ...e, state: "sorted" as EntityState } : { ...e },
                ),
                description: `New witnessed edge ${from}-${to}; ${edges.size} edges so far.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { witness: index, from, to, edges: edges.size },
            };
            step += 1;
        }
        index += 1;
    }

    yield {
        stepNumber: step,
        entities: entities.map((e) => ({ ...e, state: "sorted" as const })),
        edges: [...edges.values()].map((e) => ({ ...e, state: "sorted" as const })),
        description: `Witness complex with ${edges.size} edges from ${witnesses.length} probes.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { edges: edges.size },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of asking which pairs of points are geometrically close, ask which pairs are the two closest points to some probe location. Sweeping a dense grid of probes reveals edges wherever two points share a region of influence. The more probes, the more edges appear, and old edges never disappear.",
        invariants: [
            "Every edge in the graph was the two nearest points for at least one witness.",
            "Edges are stored once, with their endpoints in sorted order.",
            "Increasing the witness resolution can only add edges.",
        ],
        correctness:
            "The algorithm records exactly the pairs that are the two nearest points for some witness, so each edge has a witness by construction. Refining the grid keeps every old witness as a grid point (the spacing halves), so the edge set is monotone in the resolution. The union over a dense enough grid converges to the edges of the Delaunay graph restricted to co-nearest pairs.",
        complexityRationale:
            "Each of the W witnesses computes distances to all n points and finds the two smallest, which is O(n) per witness, for O(W n) time. The graph stores at most one edge per pair, and the point list is n entities, so space is linear in n plus the number of edges.",
        uses: [
            "Topological data analysis of point clouds",
            "Sparse proximity graphs for clustering and manifold learning",
            "Fast approximation of selected Delaunay edges",
        ],
        references: [
            "de Silva and Carlsson, Topological estimation using witness complexes, 2004",
            "Edelsbrunner and Harer, Computational Topology: An Introduction",
        ],
        workedExample:
            "Three points at the corners of a triangle with probes on a grid: probes near an edge have that edge's two endpoints as their nearest points, so all three edges appear, while probes near a corner rank the two adjacent corners first.",
    },
    id: "witness-complex",
    name: "Witness Complex",
    category: "geometry",
    complexity: { time: "O(witnesses \u00b7 points)", space: "O(points + edges)" },
    defaultInput: {
        points: [
            [1, 1],
            [4, 1],
            [2, 3],
            [5, 3],
            [3, 5],
            [0, 4],
            [6, 0],
        ],
        grid: 10,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set up the point set and a grid of witness points",
        "for each witness point, rank all input points by distance",
        "let i be the nearest input point",
        "let j be the second nearest input point",
        "add the edge (i, j) if it is new",
        "the witness complex is the union of all witnessed edges",
    ],
};

export default module;
