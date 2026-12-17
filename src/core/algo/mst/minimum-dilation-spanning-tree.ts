/**
 * minimum-dilation-spanning-tree.ts - Minimum Dilation Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A spanning tree keeps every vertex connected but can stretch distances: two
 * vertices that are close in the graph may be far apart in the tree. The
 * dilation of a tree is the worst such stretch,
 *
 *     max over pairs u,v of  dist_T(u,v) / dist_G(u,v),
 *
 * where dist_G is the shortest-path distance in the original graph. This
 * module enumerates every spanning tree of a small graph, computes its all-
 * pairs distances, and keeps the tree with the smallest dilation. Ties are
 * broken by total edge weight and then by the edge-set bitmask.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E (V + E) + V^3) – subset scan, tree distances, Floyd-Warshall
 *   Space: O(V^2 + E) for the distance matrix and the graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges chosen by the candidate tree are `path`; the rest are `unvisited`.
 *   - The pair that attains the candidate's dilation turns `comparing`.
 *   - A subset that is not a spanning tree is rejected with `error` edges.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = [string, string, number];

const INFINITY = Number.POSITIVE_INFINITY;
const EPSILON = 1e-12;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: Edge[] } | null) ?? {};
    const edgeList: Edge[] = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 1],
        ["A", "D", 1],
        ["B", "C", 1],
        ["B", "D", 1],
        ["C", "D", 1],
        ["C", "E", 1],
    ];
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const n = vertices.length;
    const m = edgeList.length;
    const indexOf = new Map(vertices.map((name, index) => [name, index]));

    // All-pairs shortest paths in the original graph.
    const graphDistance: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : INFINITY)),
    );
    for (const [a, b, weight] of edgeList) {
        const u = indexOf.get(a);
        const v = indexOf.get(b);
        if (u === undefined || v === undefined) continue;
        if (weight < (graphDistance[u]?.[v] ?? INFINITY)) {
            graphDistance[u]![v] = weight;
            graphDistance[v]![u] = weight;
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through =
                    (graphDistance[i]?.[k] ?? INFINITY) + (graphDistance[k]?.[j] ?? INFINITY);
                if (through < (graphDistance[i]?.[j] ?? INFINITY)) {
                    (graphDistance[i] as number[])[j] = through;
                }
            }
        }
    }

    let step = 0;
    let bestDilation = INFINITY;
    let bestMask = 0;
    let bestWeight = INFINITY;

    const frame = (
        description: string,
        codeLineNumber: number,
        mask: number,
        extra: Record<string, number | string | boolean> = {},
        pair: [number, number] | null = null,
        rejected = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((name, index) => ({
            id: `node-${name}`,
            type: "node",
            label: name,
            value: name,
            state:
                pair && (pair[0] === index || pair[1] === index)
                    ? "comparing"
                    : rejected
                      ? "error"
                      : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "vertex", index },
        }));
        const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(weight),
            state: (mask & (1 << index)) !== 0 ? (rejected ? "error" : "path") : "unvisited",
            directed: false,
        }));
        const snapshot = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                mask,
                dilation: bestDilation === INFINITY ? -1 : bestDilation,
                bestDilation: bestDilation === INFINITY ? -1 : bestDilation,
                bestMask,
                bestWeight: bestWeight === INFINITY ? -1 : bestWeight,
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame(`Read ${n} vertices and ${m} edges; all-pairs graph distances are ready.`, 0, 0);

    for (let mask = 0; mask < 1 << m; mask += 1) {
        let size = 0;
        for (let index = 0; index < m; index += 1) {
            if ((mask & (1 << index)) !== 0) size += 1;
        }
        if (size !== n - 1) continue;

        yield frame(`Examine edge subset ${mask.toString(2)} with ${size} edges.`, 1, mask);

        const parent = Array.from({ length: n }, (_, index) => index);
        const find = (x: number): number =>
            parent[x] === x ? x : (parent[x] = find(parent[x] ?? x));
        let acyclic = true;
        const treeAdjacency: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
        let totalWeight = 0;
        for (let index = 0; index < m; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            const [a, b, weight] = edgeList[index] ?? [];
            const u = indexOf.get(a ?? "") ?? 0;
            const v = indexOf.get(b ?? "") ?? 0;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                acyclic = false;
            } else {
                parent[ru] = rv;
            }
            treeAdjacency[u]?.push([v, weight ?? 1]);
            treeAdjacency[v]?.push([u, weight ?? 1]);
            totalWeight += weight ?? 0;
        }
        const roots = new Set(vertices.map((_, index) => find(index)));
        const isTree = acyclic && roots.size === 1;

        if (!isTree) {
            yield frame(
                `Reject subset ${mask.toString(2)}: it has a cycle or is disconnected.`,
                2,
                mask,
                {},
                null,
                true,
            );
            continue;
        }

        yield frame(
            `Subset ${mask.toString(2)} is a spanning tree of weight ${totalWeight}.`,
            3,
            mask,
            { totalWeight },
        );

        // All-pairs distances inside the tree (unique paths).
        const treeDistance: number[][] = Array.from({ length: n }, () =>
            new Array<number>(n).fill(INFINITY),
        );
        for (let source = 0; source < n; source += 1) {
            const stack: Array<[number, number]> = [[source, 0]];
            const row = treeDistance[source] as number[];
            row[source] = 0;
            while (stack.length > 0) {
                const [node, distance] = stack.pop() as [number, number];
                for (const [next, weight] of treeAdjacency[node] ?? []) {
                    if ((treeDistance[source]?.[next] ?? INFINITY) === INFINITY) {
                        (treeDistance[source] as number[])[next] = distance + weight;
                        stack.push([next, distance + weight]);
                    }
                }
            }
        }

        let dilation = 0;
        let pair: [number, number] = [0, 0];
        for (let u = 0; u < n; u += 1) {
            for (let v = u + 1; v < n; v += 1) {
                const base = graphDistance[u]?.[v] ?? INFINITY;
                if (!Number.isFinite(base) || base <= 0) continue;
                const ratio = (treeDistance[u]?.[v] ?? INFINITY) / base;
                if (
                    ratio > dilation + EPSILON ||
                    (Math.abs(ratio - dilation) <= EPSILON &&
                        (u < pair[0] || (u === pair[0] && v < pair[1])))
                ) {
                    dilation = ratio;
                    pair = [u, v];
                }
            }
        }

        yield frame(
            `Worst stretch is ${dilation.toFixed(3)} between ${vertices[pair[0]]} and ${vertices[pair[1]]}.`,
            4,
            mask,
            { dilation, pair: `${vertices[pair[0]]}-${vertices[pair[1]]}` },
            pair,
        );

        const better =
            dilation < bestDilation - EPSILON ||
            (Math.abs(dilation - bestDilation) <= EPSILON &&
                (totalWeight < bestWeight || (totalWeight === bestWeight && mask < bestMask)));
        if (better) {
            bestDilation = dilation;
            bestMask = mask;
            bestWeight = totalWeight;
            yield frame(
                `New best: dilation ${dilation.toFixed(3)} with weight ${totalWeight}.`,
                5,
                mask,
                { dilation, totalWeight },
                pair,
            );
        }
    }

    yield frame(
        `Done: minimum dilation ${bestDilation.toFixed(3)} achieved by edge subset ${bestMask.toString(2)} of weight ${bestWeight}.`,
        6,
        bestMask,
        {
            dilation: Number.isFinite(bestDilation) ? bestDilation : -1,
            totalWeight: Number.isFinite(bestWeight) ? bestWeight : -1,
        },
    );
}

/** The Minimum Dilation Spanning Tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-dilation-spanning-tree",
    name: "Minimum Dilation Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^E·(V+E) + V³)", space: "O(V² + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 1],
            ["A", "D", 1],
            ["B", "C", 1],
            ["B", "D", 1],
            ["C", "D", 1],
            ["C", "E", 1],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and compute all-pairs shortest distances in it",
        "enumerate edge subsets of size n-1",
        "skip subsets that are not spanning trees",
        "compute all-pairs distances inside the candidate tree",
        "for every pair, form the ratio of tree distance to graph distance",
        "take the maximum ratio as dilation and keep the smallest",
        "done: return the spanning tree with minimum dilation",
    ],
    education: {
        intuition:
            "A spanning tree is a cheapest way to stay connected, but it can be a terrible way to stay close. Dilation compares the tree's distance between every pair with the distance the full graph offers. Enumerating all trees shows the trade-off directly, and the best tree is the one whose worst pair is stretched the least.",
        invariants: [
            "Every candidate is a spanning tree: connected, acyclic, and with exactly V-1 edges.",
            "Inside a tree the path between two vertices is unique, so dist_T is well defined.",
            "The reported dilation is the maximum ratio over all pairs, never just an edge.",
        ],
        correctness:
            "The enumeration visits every subset of V-1 edges and the union-find test accepts exactly the connected acyclic ones, which are precisely the spanning trees. Tree distances are computed by depth-first traversal of the unique paths, and the ratio is maximized over all vertex pairs. Keeping the smallest ratio with a deterministic tie-break therefore returns a minimum-dilation spanning tree.",
        complexityRationale:
            "The 2^E subsets are filtered in O(E) each, every accepted tree costs O(V^2) for its distance matrix, and the graph distances come from one O(V^3) Floyd-Warshall pass. Storing the V-by-V matrices dominates space.",
        uses: [
            "Designing low-stretch communication or road backbones",
            "Embedding a metric space into a tree while limiting distortion",
            "Comparing tree metrics against full graph metrics",
        ],
        references: [
            "Low and Wagner, Minimum Dilation Spanning Trees, 2005",
            "Kortsarz and Peleg, Approximation Algorithms for Minimum Dilation Spanning Trees, 1999",
            "Garey and Johnson, Computers and Intractability, problem ND 8",
        ],
        workedExample:
            "For K4 plus a pendant at C with unit weights, every K4 pair is at graph distance 1. A star centered at A gives tree distance 2 for B-C, so its dilation is 2. Any tree on four vertices has a pair at tree distance at least 2, so 2 is optimal, and the tie-break prefers the lightest such tree.",
    },
};

export default module;
