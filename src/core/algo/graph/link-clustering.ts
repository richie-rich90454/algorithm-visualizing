/**
 * link-clustering.ts – Link Clustering (Edge Communities)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Link clustering treats edges, not vertices, as the objects to cluster. Two
 * edges that share a vertex are similar when their incident-edge neighborhoods
 * overlap, measured by the Jaccard index. Single-linkage agglomeration over
 * those similarities builds a dendrogram of edge clusters, and the partition
 * density scores each cut of the dendrogram. The best-scoring cut gives
 * overlapping vertex communities, because a vertex belongs to every cluster
 * of its incident edges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E^2 log E) for similarities, sorting, and dendrogram evaluation
 *   Space: O(E^2) for the edge-pair list and neighborhoods
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges are colored by their current cluster and labeled with their id.
 *   - Vertices incident to a cluster are highlighted.
 *   - The final frame shows the partition with maximum density.
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const CLUSTER_STATES: EntityState[] = [
    "active",
    "visited",
    "path",
    "comparing",
    "pivot",
    "highlight",
];

class UnionFind {
    private parent: number[];

    constructor(size: number) {
        this.parent = Array.from({ length: size }, (_, index) => index);
    }

    find(x: number): number {
        let root = x;
        while (this.parent[root] !== root) root = this.parent[root] as number;
        let current = x;
        while (this.parent[current] !== root) {
            const next = this.parent[current] as number;
            this.parent[current] = root;
            current = next;
        }
        return root;
    }

    union(a: number, b: number): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) return false;
        this.parent[rb] = ra;
        return true;
    }
}

function normalizeGraph(graph: Adjacency): {
    vertices: string[];
    adjacency: Map<string, Set<string>>;
} {
    const adjacency = new Map<string, Set<string>>();
    const ensure = (v: string): Set<string> => {
        let set = adjacency.get(v);
        if (!set) {
            set = new Set<string>();
            adjacency.set(v, set);
        }
        return set;
    };
    for (const [u, neighbors] of Object.entries(graph)) {
        ensure(u);
        for (const v of neighbors) {
            if (u === v) continue;
            ensure(u).add(v);
            ensure(v).add(u);
        }
    }
    return { vertices: [...adjacency.keys()].sort(), adjacency };
}

function undirectedEdges(
    vertices: string[],
    adjacency: Map<string, Set<string>>,
): Array<[string, string]> {
    const edges: Array<[string, string]> = [];
    for (const u of vertices) {
        for (const v of adjacency.get(u) ?? []) {
            if (u < v) edges.push([u, v]);
        }
    }
    return edges.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

function partitionDensity(clusters: number[][], edges: Array<[string, string]>): number {
    const m = edges.length;
    if (m === 0) return 0;
    let sum = 0;
    for (const cluster of clusters) {
        const vertices = new Set<string>();
        for (const index of cluster) {
            const [u, v] = edges[index] as [string, string];
            vertices.add(u);
            vertices.add(v);
        }
        const mc = cluster.length;
        const nc = vertices.size;
        if (nc > 2) sum += (mc * (mc - nc)) / (nc - 2);
    }
    return (2 / m) * sum;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const graph: Adjacency = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "C", "D"],
        C: ["A", "B", "D"],
        D: ["A", "B", "C", "E"],
        E: ["D"],
    };
    const { vertices, adjacency } = normalizeGraph(graph);
    const edgePairs = undirectedEdges(vertices, adjacency);
    const m = edgePairs.length;
    const nodes = makeGraphNodes(vertices.length > 0 ? vertices : ["A"]);
    const edges: VisualEdge[] = edgePairs.map(([u, v], index) => ({
        id: `edge-${u}-${v}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `e${index}`,
        state: "idle",
        directed: false,
    }));

    const edgeLabel = (index: number): string => {
        const [u, v] = edgePairs[index] as [string, string];
        return `e${index}(${u}-${v})`;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, metadata: { ...n.metadata } })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const clustersOf = (uf: UnionFind): number[][] => {
        const groups = new Map<number, number[]>();
        for (let index = 0; index < m; index += 1) {
            const root = uf.find(index);
            const list = groups.get(root);
            if (list) list.push(index);
            else groups.set(root, [index]);
        }
        return [...groups.values()]
            .map((group) => group.sort((a, b) => a - b))
            .sort((a, b) => (a[0] as number) - (b[0] as number));
    };

    const vertexCommunities = (clusters: number[][]): string[] => {
        const membership = new Map<string, Set<number>>();
        clusters.forEach((cluster, clusterIndex) => {
            for (const edgeIndex of cluster) {
                const [u, v] = edgePairs[edgeIndex] as [string, string];
                for (const vertex of [u, v]) {
                    let set = membership.get(vertex);
                    if (!set) {
                        set = new Set<number>();
                        membership.set(vertex, set);
                    }
                    set.add(clusterIndex);
                }
            }
        });
        return [...membership.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([vertex, set]) => `${vertex}:{${[...set].sort((a, b) => a - b).join(",")}}`);
    };

    const paint = (clusters: number[][]): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        clusters.forEach((cluster, clusterIndex) => {
            for (const edgeIndex of cluster) {
                const [u, v] = edgePairs[edgeIndex] as [string, string];
                const edge = edges.find((e) => e.id === `edge-${u}-${v}`);
                if (edge) {
                    edge.state = CLUSTER_STATES[
                        clusterIndex % CLUSTER_STATES.length
                    ] as EntityState;
                    edge.label = `e${edgeIndex}/c${clusterIndex}`;
                }
                for (const label of [u, v]) {
                    const node = nodes.find((n) => n.id === `node-${label}`);
                    if (node) node.state = "path";
                }
            }
        });
    };

    if (m === 0) {
        yield snap("No edges to cluster.", 7, { bestDensity: 0, bestClusters: [] });
        return;
    }

    // Neighborhood of an edge: every edge incident to either endpoint.
    const neighborhood: Array<Set<number>> = [];
    for (let i = 0; i < m; i += 1) {
        const [u, v] = edgePairs[i] as [string, string];
        const set = new Set<number>();
        edgePairs.forEach(([a, b], j) => {
            if (a === u || a === v || b === u || b === v) set.add(j);
        });
        neighborhood.push(set);
    }

    const initialClusters = Array.from({ length: m }, (_, index) => [index]);
    let bestDensity = partitionDensity(initialClusters, edgePairs);
    let bestClusters = initialClusters.map((cluster) => [...cluster]);

    paint(initialClusters);
    yield snap(
        `Start with ${m} singleton edge clusters; partition density is ${bestDensity.toFixed(4)}.`,
        0,
        {
            edgeCount: m,
            bestDensity,
        },
    );
    step += 1;

    const pairs: Array<{ i: number; j: number; similarity: number }> = [];
    for (let i = 0; i < m; i += 1) {
        for (let j = i + 1; j < m; j += 1) {
            const ni = neighborhood[i] as Set<number>;
            const nj = neighborhood[j] as Set<number>;
            let intersection = 0;
            for (const value of ni) if (nj.has(value)) intersection += 1;
            const union = ni.size + nj.size - intersection;
            pairs.push({ i, j, similarity: union === 0 ? 0 : intersection / union });
        }
    }
    yield snap(`Computed Jaccard similarity for ${pairs.length} edge pair(s).`, 1, {
        pairCount: pairs.length,
    });
    step += 1;

    pairs.sort((a, b) => b.similarity - a.similarity || a.i - b.i || a.j - b.j);
    yield snap(
        `Sorted pairs; the closest pair is (${edgeLabel(pairs[0]?.i ?? 0)}, ${edgeLabel(pairs[0]?.j ?? 0)}) at ${(pairs[0]?.similarity ?? 0).toFixed(4)}.`,
        2,
        { pairCount: pairs.length },
    );
    step += 1;

    yield snap(`Track the best partition density, starting at ${bestDensity.toFixed(4)}.`, 3, {
        bestDensity,
    });
    step += 1;

    const uf = new UnionFind(m);
    for (const { i, j, similarity } of pairs) {
        yield snap(
            `Consider merging ${edgeLabel(i)} and ${edgeLabel(j)} at similarity ${similarity.toFixed(4)}.`,
            4,
            {
                edgeA: edgeLabel(i),
                edgeB: edgeLabel(j),
                similarity,
                bestDensity,
            },
        );
        step += 1;

        if (!uf.union(i, j)) continue;
        const clusters = clustersOf(uf);
        const density = partitionDensity(clusters, edgePairs);
        paint(clusters);
        yield snap(`Merged; partition density is now ${density.toFixed(4)}.`, 5, {
            clusters: clusters.map((cluster) => cluster.map(edgeLabel).join(",")),
            partitionDensity: density,
            bestDensity,
        });
        step += 1;

        if (density > bestDensity + 1e-12) {
            bestDensity = density;
            bestClusters = clusters.map((cluster) => [...cluster]);
            yield snap(`New best partition density ${bestDensity.toFixed(4)}.`, 6, {
                bestDensity,
                bestClusters: bestClusters.map((cluster) => cluster.map(edgeLabel).join(",")),
            });
            step += 1;
        }
    }

    paint(bestClusters);
    yield snap(
        `Done: best partition density ${bestDensity.toFixed(4)} with ${bestClusters.length} edge cluster(s).`,
        7,
        {
            bestDensity,
            bestClusters: bestClusters.map((cluster) => cluster.map(edgeLabel).join(",")),
            vertexCommunities: vertexCommunities(bestClusters),
        },
    );
}

const module: AlgorithmModule = {
    id: "link-clustering",
    name: "Link Clustering",
    category: "graph",
    complexity: { time: "O(E^2 log E)", space: "O(E^2)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C", "E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "edges <- unique undirected edges; clusters <- one per edge",
        "for each edge pair: similarity <- Jaccard of incident-edge neighborhoods",
        "sort pairs by decreasing similarity",
        "bestDensity <- partition density of the singleton partition",
        "for each pair (e, f) in order:",
        "  merge the clusters of e and f",
        "  density <- partition density; if density > bestDensity, keep it",
        "done: report the best edge partition and its vertex communities",
    ],
    education: {
        intuition:
            "In many networks communities overlap at vertices, but edges belong to exactly one dense group. Clustering edges instead of vertices sidesteps the overlap problem: similar edges (those whose endpoints see the same neighbors) merge first, and a cut through the resulting dendrogram gives a partition of edges that induces overlapping vertex communities.",
        invariants: [
            "Each edge belongs to exactly one cluster at every cut of the dendrogram.",
            "Merging only joins clusters, so the number of clusters decreases by one per successful merge.",
            "The recorded best density is the maximum over all cuts examined so far.",
        ],
        correctness:
            "Single-linkage merges pairs in decreasing similarity, so every cut of the dendrogram corresponds to a threshold partition of the edges. Partition density scores each cut, and taking the maximum over all cuts returns the best edge partition for this similarity measure. Vertex communities are then the unions of incident edge clusters, which is the definition of the overlapping cover.",
        complexityRationale:
            "There are O(E^2) edge pairs, each similarity costs O(E) with the neighborhood sets, and sorting costs O(E^2 log E). Evaluating every merge recomputes the density over at most E clusters, which is dominated by the same bound. Storing the pairs and neighborhoods takes O(E^2) space.",
        uses: [
            "Finding overlapping communities in social and biological networks",
            "Analyzing edge roles when vertices belong to several groups",
            "Comparing edge partitions with vertex partitions in network science",
        ],
        references: [
            "Ahn, Bagrow, and Lehmann, Link communities reveal multiscale complexity in networks, Nature, 2010",
            "Evans and Lambiotte, Line graphs, link partitions, and overlapping communities, Physical Review E, 2009",
            "Fortunato, Community detection in graphs, Physics Reports, 2010",
        ],
        workedExample:
            "On a triangle a-b-c-a plus a pendant c-d, the three triangle edges have high mutual Jaccard similarity and merge first, while the pendant edge merges later. The best cut separates the triangle cluster from the pendant edge, giving vertex communities a, b in one group and c shared between both.",
    },
};

export default module;
