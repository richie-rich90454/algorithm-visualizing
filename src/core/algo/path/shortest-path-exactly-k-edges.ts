/**
 * shortest-path-exactly-k-edges.ts - Cheapest Walk With Exactly k Edges
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Find the minimum total weight of a walk from s to t that uses exactly k
 * edges. Unlike the ordinary shortest path, the walk may revisit vertices and
 * edges, and a cheaper route with fewer than k edges is not allowed. The
 * standard solution is a layered dynamic program: layer j stores the best cost
 * to reach every vertex using exactly j edges, and layer j+1 relaxes every
 * edge out of layer j.
 *
 * Negative edge weights are fine because the number of edges is fixed: no
 * negative cycle can be traversed more than k times. The predecessor of each
 * layer entry is recorded so the walk can be rebuilt.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k·E) – one edge scan per layer
 *   Space: O(k·V) for the distance and predecessor layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are circles labeled with their current layer distance.
 *   - The edge being relaxed is `active`; an improved target is `comparing`.
 *   - The rebuilt walk is drawn with `path` edges in the final frames.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type WeightedGraph = Record<string, Array<[string, number]>>;
type Edge = { from: string; to: string; weight: number; index: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { graph?: WeightedGraph; start?: string; target?: string; k?: number } | null) ?? {};
    const graph: WeightedGraph = task.graph ?? {
        A: [
            ["B", 2],
            ["C", 5],
        ],
        B: [
            ["C", 1],
            ["D", 4],
        ],
        C: [
            ["D", 1],
            ["E", 6],
        ],
        D: [["E", 2]],
        E: [],
    };
    const start = task.start ?? "A";
    const target = task.target ?? "E";
    const k = Math.max(0, Math.min(12, Math.round(task.k ?? 3)));

    const vertices: string[] = [];
    const seen = new Set<string>();
    for (const [from, neighbors] of Object.entries(graph)) {
        if (!seen.has(from)) {
            seen.add(from);
            vertices.push(from);
        }
        for (const [to] of neighbors) {
            if (!seen.has(to)) {
                seen.add(to);
                vertices.push(to);
            }
        }
    }
    const edges: Edge[] = [];
    for (const [from, neighbors] of Object.entries(graph)) {
        neighbors.forEach(([to, weight], index) => {
            edges.push({ from, to, weight, index });
        });
    }

    const layers: Array<Map<string, number>> = [];
    const parents: Array<Map<string, string>> = [];
    const base = new Map<string, number>();
    for (const vertex of vertices) base.set(vertex, Number.POSITIVE_INFINITY);
    base.set(start, 0);
    layers.push(base);
    parents.push(new Map());

    let step = 0;
    const path: string[] = [];

    const display = (value: number | undefined): string =>
        value === undefined || value === Number.POSITIVE_INFINITY ? "inf" : String(value);

    const frame = (
        description: string,
        codeLineNumber: number,
        layer: number,
        extra: Record<string, number | string | boolean> = {},
        activeEdge: Edge | null = null,
    ): VisualFrame => {
        const current = layers[layer] ?? new Map<string, number>();
        const entities: VisualEntity[] = vertices.map((vertex) => ({
            id: `node-${vertex}`,
            type: "node",
            label: `${vertex}:${display(current.get(vertex))}`,
            value: vertex,
            state:
                activeEdge && (activeEdge.from === vertex || activeEdge.to === vertex)
                    ? "comparing"
                    : current.get(vertex) !== undefined && Number.isFinite(current.get(vertex))
                      ? "visited"
                      : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "vertex", distance: current.get(vertex) ?? "inf" },
        }));
        const visualEdges: VisualEdge[] = edges.map((edge) => {
            const onPath =
                path.length > 0 &&
                path.some((vertex, index) => vertex === edge.from && path[index + 1] === edge.to);
            const active = activeEdge !== null && activeEdge.from === edge.from && activeEdge.to === edge.to && activeEdge.index === edge.index;
            return {
                id: `edge-${edge.from}-${edge.to}-${edge.index}`,
                sourceId: `node-${edge.from}`,
                targetId: `node-${edge.to}`,
                label: String(edge.weight),
                state: active ? "active" : onPath ? "path" : "unvisited",
                directed: true,
            };
        });
        const snapshot = {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                layer,
                distance: layers[k]?.get(target) ?? Number.POSITIVE_INFINITY,
                path: path.join("->"),
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame(
        `Exactly ${k} edges from ${start} to ${target}: layer 0 has ${start} at cost 0.`,
        0,
        0,
    );

    for (let layer = 1; layer <= k; layer += 1) {
        const previous = layers[layer - 1] ?? new Map<string, number>();
        const current = new Map<string, number>();
        for (const vertex of vertices) current.set(vertex, Number.POSITIVE_INFINITY);
        layers.push(current);
        parents.push(new Map());

        yield frame(
            `Layer ${layer}: relax every edge from layer ${layer - 1}.`,
            1,
            layer,
        );

        for (const edge of edges) {
            const source = previous.get(edge.from) ?? Number.POSITIVE_INFINITY;
            yield frame(
                `Consider ${edge.from} -> ${edge.to} (weight ${edge.weight}).`,
                2,
                layer,
                { from: edge.from, to: edge.to, weight: edge.weight },
                edge,
            );
            if (!Number.isFinite(source)) continue;
            const candidate = source + edge.weight;
            if (candidate < (current.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
                current.set(edge.to, candidate);
                yield frame(
                    `Relax ${edge.to} to ${candidate} using ${layer} edge(s).`,
                    3,
                    layer,
                    { from: edge.from, to: edge.to, candidate, improved: true },
                    edge,
                );
                parents[layer]?.set(edge.to, edge.from);
                yield frame(
                    `Record ${edge.from} as the predecessor of ${edge.to} in layer ${layer}.`,
                    4,
                    layer,
                    { from: edge.from, to: edge.to, candidate },
                    edge,
                );
            }
        }
    }

    const best = layers[k]?.get(target) ?? Number.POSITIVE_INFINITY;
    if (Number.isFinite(best)) {
        let cursor = target;
        for (let layer = k; layer > 0; layer -= 1) {
            path.unshift(cursor);
            const parent = parents[layer]?.get(cursor);
            if (parent === undefined) break;
            cursor = parent;
        }
        path.unshift(cursor);
    }

    yield frame(
        Number.isFinite(best)
            ? `Rebuild the walk backwards: ${path.join(" -> ")}.`
            : `No walk of exactly ${k} edges reaches ${target}.`,
        5,
        k,
    );

    yield frame(
        Number.isFinite(best)
            ? `Done: the cheapest walk with exactly ${k} edges costs ${best}: ${path.join(" -> ")}.`
            : `Done: ${target} is unreachable from ${start} in exactly ${k} edges.`,
        6,
        k,
    );
}

/** The Exactly-k-Edges Shortest Walk module, registered with the engine. */
const module: AlgorithmModule = {
    id: "shortest-path-exactly-k-edges",
    name: "Shortest Path With Exactly k Edges",
    category: "shortest-path",
    complexity: { time: "O(k·E)", space: "O(k·V)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2],
                ["C", 5],
            ],
            B: [
                ["C", 1],
                ["D", 4],
            ],
            C: [
                ["D", 1],
                ["E", 6],
            ],
            D: [["E", 2]],
            E: [],
        },
        start: "A",
        target: "E",
        k: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set dist[0][s] = 0 and every other entry to infinity",
        "for each edge count j from 1 to k",
        "for every edge u to v with weight w",
        "relax dist[j][v] with dist[j-1][u] plus w",
        "record u as the predecessor when the value improves",
        "rebuild the walk from t back through the layers",
        "done: dist[k][t] is the cheapest walk with exactly k edges",
    ],
    education: {
        intuition:
            "Using exactly k edges is a resource constraint, so the problem lives in layers: layer j answers the question for walks of length j. Each layer only looks at the layer below it, and because a walk may repeat vertices, no visited set is needed. The answer is one cell of the last layer.",
        invariants: [
            "After layer j, dist[j][v] is the minimum weight of a walk from s to v with exactly j edges.",
            "Layer j depends only on layer j-1, never on the layer being filled.",
            "A predecessor recorded in layer j points to a vertex reached in layer j-1.",
        ],
        correctness:
            "Every walk of exactly j edges ends with some edge u->v, and its prefix is a walk of exactly j-1 edges to u. Taking the minimum over all such edges therefore considers every walk, and the induction starts from the empty walk at s. The predecessor chain in the final layer spells out the optimal walk, one edge per layer.",
        complexityRationale:
            "There are k layers and each scans all E edges once, so time is O(kE). Each layer stores a distance and a predecessor per vertex, giving O(kV) space.",
        uses: [
            "Routing with a fixed hop budget",
            "Detecting arbitrage with a bounded number of trades",
            "Dynamic programming over layered graphs",
        ],
        references: [
            "Bellman, On a Routing Problem, Quarterly of Applied Mathematics 1958",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
            "Dreyfus, An Appraisal of Some Shortest-Path Algorithms, Operations Research 1969",
        ],
        workedExample:
            "From A to E with exactly 3 edges: A-B-D-E costs 2+4+2 = 8, A-C-D-E costs 5+1+2 = 8, and A-B-C-E costs 2+1+6 = 9. The first two tie at 8, and the scan order keeps the first one it finds. The layer table shows the tie as equal entries in layer 3.",
    },
};

export default module;
