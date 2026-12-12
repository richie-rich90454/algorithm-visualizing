/**
 * hdbscan-clustering.ts - Hierarchical Density-Based Clustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HDBSCAN removes the fixed radius of DBSCAN. It first replaces the distance
 * between two points by their mutual reachability, the largest of each point's
 * core distance and the plain distance, which shrinks sparse regions and keeps
 * dense ones. A minimum spanning tree of that metric defines a single-linkage
 * hierarchy. The hierarchy is condensed by discarding clusters smaller than a
 * minimum size, each remaining cluster is scored by its stability, and the most
 * stable clusters are selected by excess of mass. Points outside every
 * selected cluster are labeled noise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for the dense MST plus O(n log n) for the hierarchy sort
 *   Space: O(n) for the tree, O(n^2) for the pairwise reachability view
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes sit at the point coordinates and take the color of their final
 *     cluster, or the noise state.
 *   - Meta carries core distances, the MST edges, the stability table, and the
 *     selected clusters.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

export interface MstEdge {
    u: number;
    v: number;
    w: number;
}

interface HierarchyNode {
    id: number;
    birth: number;
    children: number[];
    size: number;
}

interface CondensedCluster {
    id: number;
    birth: number;
    hierarchyNode: number;
    parent: number;
    children: number[];
    stability: number;
}

/** Euclidean distance between two points. */
function distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance from each point to its minSamples-th nearest neighbor. */
export function coreDistances(points: Point[], minSamples: number): number[] {
    const k = Math.max(1, Math.min(minSamples, points.length - 1));
    return points.map((point, i) => {
        const others = points
            .filter((_other, j) => j !== i)
            .map((other) => distance(point, other))
            .sort((a, b) => a - b);
        return others[k - 1] ?? 0;
    });
}

/** Prim's minimum spanning tree over mutual reachability. */
export function mutualReachabilityMst(points: Point[], core: number[]): MstEdge[] {
    const n = points.length;
    if (n < 2) {
        return [];
    }
    const inTree = new Array<boolean>(n).fill(false);
    const best = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    const parent = new Array<number>(n).fill(-1);
    const edges: MstEdge[] = [];
    best[0] = 0;
    for (let iteration = 0; iteration < n; iteration += 1) {
        let u = -1;
        for (let i = 0; i < n; i += 1) {
            if (!inTree[i] && (u === -1 || (best[i] ?? 0) < (best[u] ?? 0))) {
                u = i;
            }
        }
        if (u === -1) {
            break;
        }
        inTree[u] = true;
        if ((parent[u] ?? -1) >= 0) {
            edges.push({ u: parent[u]!, v: u, w: best[u] ?? 0 });
        }
        for (let v = 0; v < n; v += 1) {
            if (inTree[v]) {
                continue;
            }
            const weight = Math.max(core[u] ?? 0, core[v] ?? 0, distance(points[u]!, points[v]!));
            if (weight < (best[v] ?? Number.POSITIVE_INFINITY)) {
                best[v] = weight;
                parent[v] = u;
            }
        }
    }
    return edges;
}

/** Node entities positioned at the points. */
function makeNodes(
    points: Point[],
    states: EntityState[],
    labels: number[],
    active: number,
): VisualEntity[] {
    return points.map((point, index) => ({
        id: `node-${index}`,
        type: "node" as const,
        label: labels[index]! >= 0 ? `c${labels[index]}` : "noise",
        value: `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`,
        state: index === active ? ("highlight" as const) : states[index]!,
        x: point.x,
        y: point.y,
        width: 0,
        height: 0,
        metadata: { index, x: point.x, y: point.y, cluster: labels[index]! },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { points?: number[][]; minSamples?: number; minClusterSize?: number } | null) ??
        {};
    const raw =
        Array.isArray(task.points) && task.points.length >= 3
            ? task.points
            : [
                  [0.92, 1.03],
                  [1.06, 0.95],
                  [1.01, 1.09],
                  [1.08, 1.02],
                  [4.91, 1.04],
                  [5.07, 0.93],
                  [5.02, 1.08],
                  [5.09, 1.01],
                  [2.93, 5.04],
                  [3.08, 4.92],
                  [3.01, 5.09],
                  [3.06, 5.01],
                  [8.5, 8.5],
                  [-4.0, -3.0],
              ];
    const points: Point[] = raw.map((pair) => ({ x: pair[0] ?? 0, y: pair[1] ?? 0 }));
    const n = points.length;
    const minSamples =
        typeof task.minSamples === "number"
            ? Math.max(1, Math.min(n - 1, Math.floor(task.minSamples)))
            : 3;
    const minClusterSize =
        typeof task.minClusterSize === "number"
            ? Math.max(2, Math.min(n, Math.floor(task.minClusterSize)))
            : 4;

    const neutral = new Array<EntityState>(n).fill("unvisited");
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: [],
        description: `${n} points, min samples ${minSamples}, minimum cluster size ${minClusterSize}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, minSamples, minClusterSize },
    };
    step += 1;

    const core = coreDistances(points, minSamples);
    let farthest = 0;
    core.forEach((value, index) => {
        if (value > (core[farthest] ?? 0)) {
            farthest = index;
        }
    });
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), farthest),
        edges: [],
        description: `Core distances computed; the largest is ${(core[farthest] ?? 0).toFixed(4)} at point ${farthest}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { coreDistances: core.slice(), minSamples },
    };
    step += 1;

    const reachability: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < n; j += 1) {
            row.push(
                i === j
                    ? 0
                    : Math.max(core[i] ?? 0, core[j] ?? 0, distance(points[i]!, points[j]!)),
            );
        }
        reachability.push(row);
    }
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: [],
        description: `Mutual reachability matrix built: entries are max(core(i), core(j), distance(i, j)).`,
        codeLineNumber: 1,
        layout: "point",
        meta: { reachability },
    };
    step += 1;

    const mst = mutualReachabilityMst(points, core);
    const treeEdges: VisualEdge[] = [];
    for (let e = 0; e < mst.length; e += 1) {
        const edge = mst[e]!;
        treeEdges.push({
            id: `edge-${edge.u}-${edge.v}`,
            sourceId: `node-${edge.u}`,
            targetId: `node-${edge.v}`,
            label: edge.w.toFixed(3),
            state: "path",
            directed: false,
        });
        yield {
            stepNumber: step,
            entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), edge.v),
            edges: treeEdges.map((item) => ({ ...item })),
            description: `Add MST edge ${edge.u}-${edge.v} with mutual reachability ${edge.w.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                mstEdges: mst.slice(0, e + 1).map((item) => [item.u, item.v, item.w]),
                weight: edge.w,
            },
        };
        step += 1;
    }

    const sorted = mst.slice().sort((a, b) => a.w - b.w);
    const minWeight = Math.max(1e-9, sorted[0]?.w ?? 1);
    const maxWeight = Math.max(minWeight, sorted[sorted.length - 1]?.w ?? minWeight);
    const lambdaMax = 1 / minWeight;
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: treeEdges.map((item) => ({ ...item })),
        description: `Edges sorted from ${minWeight.toFixed(4)} to ${maxWeight.toFixed(4)}; lambda runs from ${(1 / maxWeight).toFixed(4)} to ${lambdaMax.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { sortedWeights: sorted.map((edge) => edge.w), lambdaMax },
    };
    step += 1;

    const nodes: HierarchyNode[] = points.map((_point, index) => ({
        id: index,
        birth: lambdaMax,
        children: [],
        size: 1,
    }));
    const uf = points.map((_point, index) => index);
    const find = (value: number): number => {
        let root = value;
        while (uf[root] !== root) {
            root = uf[root]!;
        }
        let cursor = value;
        while (uf[cursor] !== cursor) {
            const next = uf[cursor]!;
            uf[cursor] = root;
            cursor = next;
        }
        return root;
    };
    const componentNode = new Map<number, number>();
    for (let i = 0; i < n; i += 1) {
        componentNode.set(i, i);
    }
    for (const edge of sorted) {
        const ra = find(edge.u);
        const rb = find(edge.v);
        if (ra === rb) {
            continue;
        }
        const lambda = 1 / Math.max(edge.w, 1e-9);
        const left = componentNode.get(ra) ?? ra;
        const right = componentNode.get(rb) ?? rb;
        const id = nodes.length;
        nodes.push({
            id,
            birth: lambda,
            children: [left, right],
            size: (nodes[left]?.size ?? 0) + (nodes[right]?.size ?? 0),
        });
        uf[ra] = rb;
        componentNode.set(rb, id);
    }
    const root = nodes.length - 1;
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: [],
        description: `Single-linkage hierarchy finished with ${nodes.length - n} merge nodes and root lambda ${(nodes[root]?.birth ?? 0).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { mergeNodes: nodes.length - n, rootBirth: nodes[root]?.birth ?? 0 },
    };
    step += 1;

    const clusters: CondensedCluster[] = [];
    const owner = new Array<number>(n).fill(-1);
    const newCluster = (birth: number, hierarchyNode: number, parent: number): number => {
        const id = clusters.length;
        clusters.push({ id, birth, hierarchyNode, parent, children: [], stability: 0 });
        if (parent >= 0) {
            clusters[parent]!.children.push(id);
        }
        return id;
    };
    const assignOwner = (nodeId: number, clusterId: number): void => {
        const stack = [nodeId];
        while (stack.length > 0) {
            const current = stack.pop()!;
            const node = nodes[current]!;
            if (node.children.length === 0) {
                owner[current] = clusterId;
            } else {
                stack.push(...node.children);
            }
        }
    };
    const exitLambdaOf = (nodeId: number, parentBirth: number): number =>
        nodes[nodeId]!.children.length === 0 ? parentBirth : nodes[nodeId]!.birth;
    const walk = (nodeId: number, clusterId: number): void => {
        const node = nodes[nodeId]!;
        const cluster = clusters[clusterId]!;
        if (node.children.length === 0) {
            owner[nodeId] = clusterId;
            return;
        }
        const big = node.children.filter((child) => nodes[child]!.size >= minClusterSize);
        if (big.length === 2) {
            cluster.stability += node.size * (node.birth - cluster.birth);
            const left = newCluster(node.birth, big[0]!, clusterId);
            const right = newCluster(node.birth, big[1]!, clusterId);
            walk(big[0]!, left);
            walk(big[1]!, right);
            return;
        }
        if (big.length === 1) {
            const bigId = big[0]!;
            const smallId = node.children.find((child) => child !== bigId) ?? bigId;
            cluster.stability +=
                nodes[smallId]!.size * (exitLambdaOf(smallId, node.birth) - cluster.birth);
            assignOwner(smallId, clusterId);
            walk(bigId, clusterId);
            return;
        }
        for (const child of node.children) {
            cluster.stability +=
                nodes[child]!.size * (exitLambdaOf(child, node.birth) - cluster.birth);
            assignOwner(child, clusterId);
        }
    };
    const rootCluster = newCluster(0, root, -1);
    walk(root, rootCluster);

    const stabilityTable = clusters.map((cluster) => [
        cluster.id,
        cluster.birth,
        cluster.stability,
    ]);
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: [],
        description: `Condensed tree keeps ${clusters.length} clusters of at least ${minClusterSize} points and scores each by stability.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { stabilityTable, keptCount: clusters.length },
    };
    step += 1;

    const order = clusters.slice().sort((a, b) => b.birth - a.birth);
    const selected = new Map<number, boolean>();
    const best = new Map<number, number>();
    for (const cluster of order) {
        const childSum = cluster.children.reduce(
            (total, child) => total + (best.get(child) ?? 0),
            0,
        );
        if (cluster.stability >= childSum) {
            selected.set(cluster.id, true);
            best.set(cluster.id, cluster.stability);
        } else {
            selected.set(cluster.id, false);
            best.set(cluster.id, childSum);
        }
    }
    const selectionTable = clusters.map((cluster) => [
        cluster.id,
        cluster.stability,
        selected.get(cluster.id) ? 1 : 0,
    ]);
    yield {
        stepNumber: step,
        entities: makeNodes(points, neutral, new Array<number>(n).fill(-1), -1),
        edges: [],
        description: `Excess of mass accepts ${[...selected.values()].filter(Boolean).length} candidates before nested ones are removed.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { selectionTable },
    };
    step += 1;

    const labels = new Array<number>(n).fill(-1);
    const clusterLabel = new Map<number, number>();
    let label = 0;
    for (const cluster of clusters) {
        if (!selected.get(cluster.id)) {
            continue;
        }
        let ancestor = cluster.parent;
        let nested = false;
        while (ancestor >= 0) {
            if (selected.get(ancestor)) {
                nested = true;
                break;
            }
            ancestor = clusters[ancestor]!.parent;
        }
        if (nested) {
            continue;
        }
        clusterLabel.set(cluster.id, label);
        label += 1;
    }
    for (let point = 0; point < n; point += 1) {
        let clusterId = owner[point]!;
        while (clusterId >= 0) {
            if (clusterLabel.has(clusterId)) {
                labels[point] = clusterLabel.get(clusterId)!;
                break;
            }
            clusterId = clusters[clusterId]!.parent;
        }
    }
    const states: EntityState[] = labels.map((value) => (value >= 0 ? "sorted" : "unvisited"));
    const labelNames = [...new Set(labels.filter((value) => value >= 0))].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeNodes(points, states, labels, -1),
        edges: [],
        description: `Done: ${labelNames.length} clusters and ${labels.filter((value) => value < 0).length} noise points.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            labels,
            clusterCount: labelNames.length,
            noiseCount: labels.filter((value) => value < 0).length,
            coreDistances: core.slice(),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "DBSCAN needs one radius for the whole dataset, which is impossible when clusters have different densities. HDBSCAN instead looks at all radii at once. Its core distance makes sparse points pay a penalty, its spanning tree records how clusters merge as the radius grows, and the condensed tree keeps only merges that produce something big enough to be a cluster. Stability then rewards clusters that persist over a long range of radii, so the user only has to say how many points a cluster needs.",
        invariants: [
            "Every MST edge weight is at least each endpoint's core distance.",
            "A cluster's birth lambda is smaller than the birth lambda of any of its condensed children.",
            "Selected clusters never nest, because a nested candidate is discarded when an ancestor is selected.",
        ],
        correctness:
            "The mutual reachability graph is symmetric, so Prim's algorithm returns a minimum spanning tree, and the single-linkage hierarchy is exactly the sequence of components formed as edges are added in increasing distance order. Condensing attaches subtrees below the minimum size to their parent at the lambda where they fall out, and stability is the integral of each cluster's persistence over lambda, which is precisely the excess of mass criterion. Choosing a node when its stability dominates the sum of its children's best selections maximizes total stability over antichains, and every point receives the label of the nearest selected cluster above it or noise by construction.",
        complexityRationale:
            "Building all pairwise mutual reachabilities and running dense Prim takes quadratic time, the edge sort takes O(n log n), and each hierarchy node is visited a constant number of times. The condensed tree uses linear space, though the pairwise reachability matrix shown for teaching is quadratic.",
        uses: [
            "Clustering geospatial data with varying density such as crime hotspots",
            "Anomaly detection, since noise points are explicit",
            "Customer segmentation without choosing a distance scale",
        ],
        references: [
            "Campello, Moulavi, and Sander, Density-Based Clustering Based on Hierarchical Density Estimates, PAKDD 2013",
            "McInnes, Healy, and Astels, hdbscan: Hierarchical Density Based Clustering, Journal of Open Source Software, 2017",
            "Ester, Kriegel, Sander, and Xu, A Density-Based Algorithm for Discovering Clusters in Large Spatial Databases, KDD 1996",
        ],
        workedExample:
            "Three tight groups sit at very small mutual reachability while two isolated points only connect at large distances. The spanning tree merges each group internally first, so each group persists over a wide range of lambda, and its stability beats the single cluster that would form at a large radius. The isolated points fall out below the minimum size and are labeled noise.",
    },
    id: "hdbscan-clustering",
    name: "HDBSCAN Clustering",
    category: "ml-ai",
    complexity: { time: "O(n^2 + n log n)", space: "O(n)" },
    defaultInput: {
        points: [
            [0.92, 1.03],
            [1.06, 0.95],
            [1.01, 1.09],
            [1.08, 1.02],
            [4.91, 1.04],
            [5.07, 0.93],
            [5.02, 1.08],
            [5.09, 1.01],
            [2.93, 5.04],
            [3.08, 4.92],
            [3.01, 5.09],
            [3.06, 5.01],
            [8.5, 8.5],
            [-4.0, -3.0],
        ],
        minSamples: 3,
        minClusterSize: 4,
    },
    visualType: "point",
    run,
    pseudocode: [
        "compute the core distance of every point",
        "define mutual reachability as the largest of the two core distances and the point distance",
        "build a minimum spanning tree on mutual reachability",
        "sort the tree edges from smallest to largest distance",
        "merge components into a single-linkage hierarchy",
        "condense the hierarchy and accumulate cluster stability",
        "select clusters by excess of mass",
        "done: assign every point to a selected cluster or noise",
    ],
};

export default module;
