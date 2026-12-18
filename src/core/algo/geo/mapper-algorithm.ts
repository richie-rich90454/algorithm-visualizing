/**
 * mapper-algorithm.ts - The Mapper algorithm for topological data summaries
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mapper turns a point cloud into a graph in four steps:
 *
 *   1. choose a filter f, here the x coordinate;
 *   2. cover the filter range with overlapping intervals;
 *   3. cluster the points inside each interval;
 *   4. connect two clusters when their intervals overlap and they share a
 *      point.
 *
 * The result is the nerve of the cover-with-clusters, a graph that preserves
 * the connectivity of the data at the scale of the chosen filter and clusters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(intervals * points^2) for the pairwise clustering
 *   Space: O(intervals * points) for cluster membership
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points inside the current interval are BLUE (active).
 *   - Cluster nodes are YELLOW when created and GREEN in the final graph.
 *   - Mapper edges connect clusters that share a point.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A point can belong to several intervals and therefore several nodes.
 *   - Single-linkage clustering at epsilon is exactly connected components of
 *     the epsilon graph.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MapperInput {
    points?: Array<[number, number]>;
    intervals?: number;
    overlap?: number;
    epsilon?: number;
}

interface Cluster {
    interval: number;
    index: number;
    members: number[];
    cx: number;
    cy: number;
}

const SCALE = 20;

function makePointEntities(
    points: Array<[number, number]>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return points.map((point, index) => ({
        id: `p-${index}`,
        type: "node",
        label: `p${index}`,
        value: [point[0], point[1]],
        state: states.get(index) ?? "idle",
        x: point[0] * SCALE,
        y: -point[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function makeClusterEntities(clusters: Cluster[], newest: number): VisualEntity[] {
    return clusters.map((cluster, index) => ({
        id: `n-${cluster.interval}-${cluster.index}`,
        type: "node",
        label: `${cluster.interval}.${cluster.index}`,
        value: [cluster.cx, cluster.cy],
        state: index === newest ? "active" : "visited",
        x: cluster.cx * SCALE,
        y: -cluster.cy * SCALE,
        width: 0,
        height: 0,
        metadata: {
            interval: cluster.interval,
            members: cluster.members.join(","),
        },
    }));
}

function clusterEdges(clusters: Cluster[], keys: Set<string>, newest: string): VisualEdge[] {
    const byKey = new Map(clusters.map((c) => [`n-${c.interval}-${c.index}`, c]));
    const edges: VisualEdge[] = [];
    for (const key of keys) {
        const [left, right] = key.split("--");
        if (!left || !right) continue;
        if (!byKey.has(left) || !byKey.has(right)) continue;
        edges.push({
            id: `edge-${key}`,
            sourceId: left,
            targetId: right,
            label: "",
            state: key === newest ? "active" : "path",
            directed: false,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MapperInput | null) ?? {};
    const points: Array<[number, number]> =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((p) => [Number(p[0] ?? 0), Number(p[1] ?? 0)] as [number, number])
            : [
                  [0, 0],
                  [1, 0.5],
                  [1, -0.5],
                  [2, 0],
                  [4, 1],
                  [5, 0],
                  [5, 1],
                  [6, 0.5],
                  [8, -1],
                  [9, 0],
                  [9, 1],
                  [10, 0.5],
              ];
    const intervalCount =
        typeof task.intervals === "number" && task.intervals > 0
            ? Math.min(12, Math.floor(task.intervals))
            : 4;
    const overlap = Math.min(
        0.9,
        Math.max(0, typeof task.overlap === "number" ? task.overlap : 0.35),
    );
    const epsilon = typeof task.epsilon === "number" && task.epsilon > 0 ? task.epsilon : 1.5;

    const filter = points.map((p) => p[0]);
    const low = Math.min(...filter);
    const high = Math.max(...filter);
    const span = high - low || 1;
    const width = span / (intervalCount - (intervalCount - 1) * overlap);
    const stride = width * (1 - overlap);
    const ranges = Array.from({ length: intervalCount }, (_, i) => {
        const start = low + i * stride;
        return [start, start + width] as [number, number];
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makePointEntities(points),
        edges: [],
        description: `Read ${points.length} points and use the x coordinate as the filter.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { points: points.length, intervals: intervalCount, epsilon },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePointEntities(points),
        edges: [],
        description: `Cover [${low}, ${high}] with ${intervalCount} intervals of width ${width.toFixed(2)} overlapping by ${overlap}.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { low, high, width, stride, overlap },
    };
    step += 1;

    const clusters: Cluster[] = [];
    const selectedByInterval: number[][] = [];

    for (let interval = 0; interval < intervalCount; interval += 1) {
        const range = ranges[interval]!;
        const selected = points
            .map((point, index) => ({ point, index }))
            .filter(({ point }) => point[0] >= range[0] && point[0] <= range[1])
            .map(({ index }) => index);
        selectedByInterval.push(selected);

        yield {
            stepNumber: step,
            entities: makePointEntities(
                points,
                new Map(selected.map((index) => [index, "active" as EntityState])),
            ),
            edges: [],
            description: `Interval ${interval} [${range[0].toFixed(2)}, ${range[1].toFixed(2)}] contains ${selected.length} points.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: { interval, count: selected.length, selected },
        };
        step += 1;

        const parent = new Map<number, number>(selected.map((index) => [index, index]));
        const find = (x: number): number => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
            let node = x;
            while ((parent.get(node) ?? node) !== root) {
                const next = parent.get(node) ?? node;
                parent.set(node, root);
                node = next;
            }
            return root;
        };
        const joins: Array<[number, number]> = [];
        for (let a = 0; a < selected.length; a += 1) {
            for (let b = a + 1; b < selected.length; b += 1) {
                const i = selected[a]!;
                const j = selected[b]!;
                const distance = Math.hypot(
                    points[i]![0] - points[j]![0],
                    points[i]![1] - points[j]![1],
                );
                if (distance > epsilon) continue;
                const ri = find(i);
                const rj = find(j);
                if (ri !== rj) {
                    parent.set(Math.max(ri, rj), Math.min(ri, rj));
                    joins.push([i, j]);
                    yield {
                        stepNumber: step,
                        entities: makePointEntities(
                            points,
                            new Map([
                                [i, "comparing"],
                                [j, "comparing"],
                            ]),
                        ),
                        edges: [
                            {
                                id: `join-${interval}-${i}-${j}`,
                                sourceId: `p-${i}`,
                                targetId: `p-${j}`,
                                label: "",
                                state: "active",
                                directed: false,
                            },
                        ],
                        description: `Interval ${interval}: join p${i} and p${j} at distance ${distance.toFixed(3)} <= ${epsilon}.`,
                        codeLineNumber: 3,
                        layout: "graph",
                        meta: { interval, i, j, distance },
                    };
                    step += 1;
                }
            }
        }
        if (joins.length === 0) {
            yield {
                stepNumber: step,
                entities: makePointEntities(
                    points,
                    new Map(selected.map((index) => [index, "active" as EntityState])),
                ),
                edges: [],
                description: `Interval ${interval}: no pair is within ${epsilon}, so each point is its own cluster.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { interval, joins: 0 },
            };
            step += 1;
        }

        const groups = new Map<number, number[]>();
        for (const index of selected) {
            const root = find(index);
            const list = groups.get(root) ?? [];
            list.push(index);
            groups.set(root, list);
        }
        const ordered = [...groups.values()].sort((x, y) => (x[0] ?? 0) - (y[0] ?? 0));
        ordered.forEach((members, index) => {
            const cx = members.reduce((sum, m) => sum + (points[m]?.[0] ?? 0), 0) / members.length;
            const cy = members.reduce((sum, m) => sum + (points[m]?.[1] ?? 0), 0) / members.length;
            const cluster: Cluster = { interval, index, members, cx, cy };
            clusters.push(cluster);
        });

        yield {
            stepNumber: step,
            entities: makeClusterEntities(clusters, clusters.length - 1),
            edges: clusterEdges(clusters, new Set(), ""),
            description: `Interval ${interval} produced ${ordered.length} cluster nodes.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: { interval, clusters: ordered.length, total: clusters.length },
        };
        step += 1;
    }

    const mapperEdges = new Set<string>();
    for (let interval = 0; interval + 1 < intervalCount; interval += 1) {
        const leftRange = ranges[interval]!;
        const rightRange = ranges[interval + 1]!;
        if (rightRange[0] > leftRange[1]) continue;
        const shared = (selectedByInterval[interval] ?? []).filter((index) =>
            (selectedByInterval[interval + 1] ?? []).includes(index),
        );
        for (const point of shared) {
            const left = clusters.find((c) => c.interval === interval && c.members.includes(point));
            const right = clusters.find(
                (c) => c.interval === interval + 1 && c.members.includes(point),
            );
            if (!left || !right) continue;
            const key = `n-${left.interval}-${left.index}--n-${right.interval}-${right.index}`;
            if (mapperEdges.has(key)) continue;
            mapperEdges.add(key);
            yield {
                stepNumber: step,
                entities: makeClusterEntities(clusters, -1),
                edges: clusterEdges(
                    clusters,
                    mapperEdges,
                    `n-${left.interval}-${left.index}--n-${right.interval}-${right.index}`,
                ),
                description: `Intervals ${interval} and ${interval + 1} share p${point}, so their clusters are connected.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: { interval, point, edge: key },
            };
            step += 1;
        }
    }
    if (mapperEdges.size === 0) {
        yield {
            stepNumber: step,
            entities: makeClusterEntities(clusters, -1),
            edges: [],
            description:
                "No cluster spans two intervals, so the Mapper graph has isolated nodes only.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { edges: 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeClusterEntities(clusters, -1),
        edges: clusterEdges(clusters, mapperEdges, ""),
        description: `Mapper graph with ${clusters.length} nodes and ${mapperEdges.size} edges.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { nodes: clusters.length, edges: mapperEdges.size },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeClusterEntities(clusters, -1),
        edges: clusterEdges(clusters, mapperEdges, ""),
        description: "Return the nerve graph: nodes are clusters, edges are shared points.",
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            nodes: clusters.map((c) => `n-${c.interval}-${c.index}`),
            edges: [...mapperEdges].sort(),
            clusters: clusters.length,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Mapper compresses a point cloud into a graph by looking at it through a filter. The filter range is sliced into overlapping windows, points in each window are clustered, and clusters that share a point are joined. The graph records which regions of the data are connected through the filter, which is why it reveals loops and flares that a single clustering would miss.",
        invariants: [
            "Every node is a cluster of points from exactly one interval.",
            "Every edge joins clusters from overlapping intervals that share a point.",
            "A point may appear in several nodes when it lies in several intervals.",
        ],
        correctness:
            "The nerve theorem says that if every cover set and every intersection is contractible, the nerve has the same homotopy type as the union of the cover. Mapper applies that construction to the pullback cover of the filter, replacing each preimage component by a cluster. Single-linkage at epsilon computes exactly the connected components of the epsilon graph, so the node and edge sets match the mathematical definition.",
        complexityRationale:
            "Each interval holds at most all points, and clustering checks every pair, so all intervals cost O(intervals * points^2). Membership lists and cluster records hold O(intervals * points) entries, and the frame stream adds a constant amount per step.",
        uses: [
            "Visualizing high-dimensional data through a graph summary",
            "Detecting loops and clusters in shape and image data",
            "Exploratory analysis of single-cell and sensor measurements",
        ],
        references: [
            "Singh, G., Memoli, F., and Carlsson, G., 'Topological methods for the analysis of high dimensional data sets and 3D object recognition', Eurographics Symposium on Point-Based Graphics, 2007",
            "Carlsson, G., 'Topology and data', Bulletin of the American Mathematical Society 46(2), 2009",
            "Edelsbrunner, H. and Harer, J., Computational Topology: An Introduction, American Mathematical Society",
        ],
        workedExample:
            "Points at x = 0, 1, 2, 4, 5, 6, 8, 9, 10 with x as filter, three intervals of width 5 and overlap 2, and epsilon 1.5 give clusters {0,1,2}, {4,5,6}, {8,9,10}. Because consecutive intervals overlap, points 4 and 8 join the middle cluster to its neighbors, producing a path of three nodes.",
    },
    id: "mapper-algorithm",
    name: "Mapper Algorithm",
    category: "geometry",
    complexity: { time: "O(I · n²)", space: "O(I · n)" },
    defaultInput: { intervals: 4, overlap: 0.35, epsilon: 1.5 },
    visualType: "graph",
    run,
    pseudocode: [
        "read the point cloud and choose the filter function",
        "cover the filter range with overlapping intervals",
        "for each interval: collect the points whose filter value falls inside",
        "cluster the collected points: join every pair within epsilon",
        "create one node per cluster at its centroid",
        "connect nodes in overlapping intervals that share a point",
        "the resulting nerve graph is the Mapper summary",
        "return nodes, edges, and the member points",
    ],
};

export default module;
