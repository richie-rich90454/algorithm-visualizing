/**
 * relative-neighborhood-graph.ts – Relative Neighborhood Graph (RNG)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The relative neighborhood graph connects two points p and q when their
 * "lune" – the intersection of the open disks of radius |pq| centered at p
 * and at q – contains no other point. Equivalently, p–q is an edge exactly
 * when there is no third point r with
 *
 *     max( |pr|, |qr| ) < |pq|.
 *
 * The RNG is a sparse proximity graph: it contains the Euclidean minimum
 * spanning tree and is itself contained in the Delaunay triangulation. It is a
 * classic structure for clustering, shape reconstruction, and geographic
 * modeling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) – every pair is checked against every other point
 *   Space: O(n^2) for the stored edges in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under test is YELLOW (comparing).
 *   - A point that blocks the lune is RED (swapped).
 *   - Accepted edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Symmetric: p–q is an edge iff q–p is.
 *   - Contains the Euclidean MST, so it is always connected.
 *   - Subgraph of the Gabriel graph and of the Delaunay triangulation.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * Build node entities for a list of points.
 *
 * @param points The points as [x, y] pairs.
 * @returns Node entities scaled for the point layout.
 */
function makePoints(points: Pt[]): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: "unvisited",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Squared Euclidean distance between two points. */
function d2(a: Pt, b: Pt): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return dx * dx + dy * dy;
}

/**
 * The Relative Neighborhood Graph generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [3, 0],
        [1, 2],
        [4, 3],
        [0, 4],
        [5, 1],
        [2, 4],
    ];

    const n = points.length;
    const entities = makePoints(points);
    const states = new Map<number, EntityState>();
    const edges: VisualEdge[] = [];
    const accepted: Array<[number, number]> = [];
    let step = 0;
    let examined = 0;

    const snapshot = (): VisualEntity[] =>
        entities.map((e) => ({
            ...e,
            state: states.get(e.metadata.index as number) ?? "unvisited",
        }));
    const edgeSnapshot = (): VisualEdge[] => edges.map((e) => ({ ...e }));
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: snapshot(),
        edges: edgeSnapshot(),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield emit(`Relative neighborhood graph over ${n} point(s).`, 0, { points: n, edges: 0 });
    yield emit(`For every unordered pair of points, test the open lune.`, 1, { points: n, edges: 0 });

    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            examined += 1;
            const pi = points[i] as Pt;
            const pj = points[j] as Pt;
            const dij = d2(pi, pj);

            states.set(i, "comparing");
            states.set(j, "comparing");
            yield emit(`Testing pair ${i}–${j} (squared distance ${dij.toFixed(2)}).`, 2, {
                pair: `${i}-${j}`,
                squaredDistance: dij,
                examined,
            });

            // Search the open lune for a blocker.
            let blocker = -1;
            for (let k = 0; k < n; k += 1) {
                if (k === i || k === j) {
                    continue;
                }
                const pk = points[k] as Pt;
                if (Math.max(d2(pi, pk), d2(pj, pk)) < dij) {
                    blocker = k;
                    break;
                }
            }

            if (blocker === -1) {
                edges.push({
                    id: `edge-${i}-${j}`,
                    sourceId: `p-${i}`,
                    targetId: `p-${j}`,
                    label: "",
                    state: "sorted",
                    directed: false,
                });
                accepted.push([i, j]);
                states.set(i, "sorted");
                states.set(j, "sorted");
                yield emit(`Lune of ${i}–${j} is empty – keeping the edge.`, 3, {
                    pair: `${i}-${j}`,
                    edges: accepted.length,
                    examined,
                });
            } else {
                states.set(blocker, "swapped");
                yield emit(`Point ${blocker} lies in the lune of ${i}–${j} – rejecting.`, 4, {
                    pair: `${i}-${j}`,
                    blocker,
                    examined,
                });
                states.set(i, "unvisited");
                states.set(j, "unvisited");
                states.set(blocker, "unvisited");
            }
        }
    }

    for (let i = 0; i < n; i += 1) {
        states.set(i, "sorted");
    }
    yield emit(
        `Relative neighborhood graph complete – ${accepted.length} edge(s) from ${examined} pair test(s).`,
        5,
        { edges: accepted.length, examined, rng: accepted.map(([a, b]) => `${a},${b}`) },
    );
}

/** The Relative Neighborhood Graph module, registered with the engine. */
const module: AlgorithmModule = {
    id: "relative-neighborhood-graph",
    name: "Relative Neighborhood Graph",
    category: "geometry",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [0, 0],
            [3, 0],
            [1, 2],
            [4, 3],
            [0, 4],
            [5, 1],
            [2, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with the point set and an empty edge list",
        "for every unordered pair p, q of points",
        "scan every other point r and compare max(|pr|, |qr|) with |pq|",
        "if no r fits inside the lune, keep p–q as an edge",
        "otherwise discard p–q because r is closer to both",
        "done: kept edges form the relative neighborhood graph",
    ],
    education: {
        intuition:
            "Two points are relative neighbors when no third point is closer to both of them than they are to each other. Picture two overlapping disks of radius equal to the pair distance, one centered at each endpoint: the lens-shaped overlap is the lune. If the lune is empty, the pair is a genuine neighbor worth connecting.",
        invariants: [
            "An accepted edge has an empty open lune, so every other point is at least as far as the pair distance from one endpoint.",
            "The edge test is symmetric in its two endpoints, so the resulting graph is undirected.",
            "Every Euclidean minimum spanning tree edge passes the test, hence the RNG is connected.",
        ],
        correctness:
            "For each unordered pair the algorithm exactly checks the defining predicate: no point r satisfies max(|pr|, |qr|) < |pq|. It accepts precisely the pairs where the predicate finds no witness and rejects the rest, so the edge set equals the definition of the relative neighborhood graph. Because the scan covers all pairs, no RNG edge is missed.",
        complexityRationale:
            "There are O(n^2) pairs and each pair may inspect all n points, giving O(n^3) distance tests. In the worst case the graph can have O(n^2) edges, so storing them takes O(n^2) space; the algorithm itself only needs O(n) working memory beyond the output.",
        uses: [
            "Shape reconstruction from scattered samples",
            "Clustering and geographic proximity analysis",
            "A sparse backbone for routing and network design",
        ],
        references: [
            "Toussaint, The Relative Neighbourhood Graph of a Finite Planar Set, Pattern Recognition (1980)",
            "Jaromczyk and Toussaint, Relative Neighborhood Graphs and Their Relatives, Proceedings of the IEEE (1992)",
        ],
        workedExample:
            "With points (0,0), (3,0) and (1,2): the pair (0,0)–(3,0) has distance 3. The third point is at distance sqrt(5) ≈ 2.24 from both endpoints, which is less than 3, so it blocks the lune and the edge is rejected. The pair (0,0)–(1,2) has distance sqrt(5); the point (3,0) is 3 away from (0,0), so it cannot block, and the edge is kept.",
    },
};

export default module;
