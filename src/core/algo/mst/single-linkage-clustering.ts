/**
 * single-linkage-clustering.ts - Single-Linkage (Nearest-Neighbor) Clustering
 *
 * Single linkage treats every point as a cluster and repeatedly merges the two
 * closest clusters. The distance between clusters is the minimum distance
 * between any of their points, so the process is exactly Kruskal's algorithm on
 * the complete distance graph: accept the shortest edge that joins two
 * different clusters until k clusters remain. The rejected edges at that point
 * are the merge distances that would fuse them further.
 *
 * Time:  O(n² log n) for n points (sorting all pairs)
 * Space: O(n²) for the distance graph
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

class DisjointSet {
    private parent: number[];
    private size: number[];

    constructor(n: number) {
        this.parent = Array.from({ length: n }, (_, index) => index);
        this.size = new Array(n).fill(1);
    }

    find(x: number): number {
        let root = x;
        while (this.parent[root] !== root) root = this.parent[root]!;
        while (this.parent[x] !== root) {
            const next = this.parent[x]!;
            this.parent[x] = root;
            x = next;
        }
        return root;
    }

    union(a: number, b: number): boolean {
        const rootA = this.find(a);
        const rootB = this.find(b);
        if (rootA === rootB) return false;
        if ((this.size[rootA] ?? 0) < (this.size[rootB] ?? 0)) {
            this.parent[rootA] = rootB;
            this.size[rootB] = (this.size[rootB] ?? 0) + (this.size[rootA] ?? 0);
        } else {
            this.parent[rootB] = rootA;
            this.size[rootA] = (this.size[rootA] ?? 0) + (this.size[rootB] ?? 0);
        }
        return true;
    }

    groups(n: number): number[][] {
        const buckets = new Map<number, number[]>();
        for (let index = 0; index < n; index += 1) {
            const root = this.find(index);
            const list = buckets.get(root) ?? [];
            list.push(index);
            buckets.set(root, list);
        }
        return [...buckets.values()].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; k?: number } | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [1, 1],
        [4, 1],
        [6, 2],
        [8, 3],
    ];
    const k = Math.max(1, Math.min(task.k ?? 2, points.length));
    const n = points.length;

    const pairs: Array<{ a: number; b: number; distance: number }> = [];
    for (let a = 0; a < n; a += 1) {
        for (let b = a + 1; b < n; b += 1) {
            const [ax, ay] = points[a] ?? [0, 0];
            const [bx, by] = points[b] ?? [0, 0];
            pairs.push({ a, b, distance: Math.hypot(ax - bx, ay - by) });
        }
    }
    const order = pairs
        .map((_, index) => index)
        .sort((left, right) => {
            const first = pairs[left]!;
            const second = pairs[right]!;
            return first.distance - second.distance || left - right;
        });

    const dsu = new DisjointSet(n);
    let clusters = n;
    const accepted: number[] = [];
    const mergeDistances: number[] = [];
    let cut = -1;

    let step = 0;
    const makeEntities = (active: number, clusterRoots: Map<number, number>): VisualEntity[] =>
        points.map(([x, y], index) => ({
            id: `point-${index}`,
            type: "node" as const,
            label: `P${index}${clusterRoots.has(dsu.find(index)) ? `·C${clusterRoots.get(dsu.find(index))}` : ""}`,
            value: index,
            state: (index === active
                ? "comparing"
                : clusterRoots.has(dsu.find(index))
                  ? "sorted"
                  : "unvisited") as EntityState,
            x,
            y,
            width: 0,
            height: 0,
            metadata: {
                cluster: dsu.find(index),
                active: index === active,
            },
        }));

    const makeEdges = (active: number): VisualEdge[] =>
        pairs.map((pair, index) => {
            let state: EntityState = "idle";
            if (accepted.includes(index)) state = "sorted";
            if (index === active) state = "active";
            if (index === cut) state = "path";
            return {
                id: `edge-${pair.a}-${pair.b}`,
                sourceId: `point-${pair.a}`,
                targetId: `point-${pair.b}`,
                label: pair.distance.toFixed(2),
                state,
                directed: false,
            };
        });

    const push = (description: string, line: number, active = -1): VisualFrame => {
        const groups = dsu.groups(n);
        const clusterRoots = new Map<number, number>();
        groups.forEach((group, index) => {
            for (const member of group) clusterRoots.set(dsu.find(member), index);
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(active >= 0 ? (pairs[active]?.a ?? -1) : -1, clusterRoots),
            edges: makeEdges(active),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k,
                clusters: groups.map((group) => group.join("-")).join("|"),
                clusterCount: clusters,
                mergeDistances: [...mergeDistances],
                accepted: [...accepted],
                cut: cut >= 0 ? (pairs[cut]?.distance ?? -1) : -1,
            },
        };
        step += 1;
        return frame;
    };

    yield push(`Each of ${n} points starts in its own cluster; target is ${k}.`, 0);
    yield push(
        `Sorted ${pairs.length} pairwise distances from ${pairs[order[0]!]?.distance.toFixed(2)} to ${pairs[order[order.length - 1]!]?.distance.toFixed(2)}.`,
        1,
    );

    for (const index of order) {
        const pair = pairs[index]!;
        yield push(
            `Consider P${pair.a}–P${pair.b} at distance ${pair.distance.toFixed(2)}.`,
            2,
            index,
        );
        if (dsu.find(pair.a) === dsu.find(pair.b)) {
            yield push(`P${pair.a} and P${pair.b} are already in one cluster; skip.`, 3, index);
            continue;
        }
        if (clusters <= k) {
            cut = index;
            yield push(
                `P${pair.a}–P${pair.b} at ${pair.distance.toFixed(2)} would merge two of the ${k} clusters; stop.`,
                3,
                index,
            );
            break;
        }
        dsu.union(pair.a, pair.b);
        accepted.push(index);
        mergeDistances.push(pair.distance);
        clusters -= 1;
        yield push(`Merge P${pair.a} and P${pair.b}; ${clusters} cluster(s) remain.`, 4, index);
    }

    yield push(
        `Done: ${k} cluster(s) remain with merge distances ${mergeDistances.map((d) => d.toFixed(2)).join(", ")}.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "single-linkage-clustering",
    name: "Single-Linkage Clustering",
    category: "mst",
    complexity: { time: "O(n² log n)", space: "O(n²)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 1],
            [4, 1],
            [6, 2],
            [8, 3],
        ],
        k: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "each point is its own cluster; build all pairwise distances",
        "sort the pairs by distance, shortest first",
        "for each pair (u, v) in order:",
        "if u and v are already joined, or only k clusters remain, record and stop",
        "otherwise merge their clusters and count one fewer cluster",
        "done: k clusters remain; the recorded distances are the merges",
    ],
    education: {
        intuition:
            "Grow clusters outward from the closest pairs. Because the distance between two clusters is the distance of their closest points, the globally closest pair of clusters always involves the shortest edge joining different clusters, which is exactly the edge Kruskal would take next.",
        invariants: [
            "Every cluster is a connected component of the accepted edges.",
            "Accepted edges are processed in nondecreasing distance order.",
            "After t merges there are n − t clusters, and every rejected edge joins two points already in one cluster.",
        ],
        correctness:
            "Kruskal's cut property guarantees that the accepted edges form a minimum spanning forest of the complete distance graph. Single-linkage with k clusters is obtained by deleting the k − 1 heaviest edges of a minimum spanning tree, so the remaining components are exactly the k single-linkage clusters. Any edge that joins two different components at that moment has distance at least the recorded merge distance.",
        complexityRationale:
            "There are n(n−1)/2 pairs to generate and sort, costing O(n² log n) time and O(n²) space. Each union-find operation is nearly constant, so the merges add only O(n α(n)).",
        uses: [
            "Hierarchical clustering in biology and taxonomy",
            "Community detection in networks",
            "Image segmentation and outlier grouping",
        ],
        references: [
            "Sibson, SLINK: An Optimally Efficient Algorithm for the Single-Link Cluster Method, 1973",
            "Gower and Ross, Minimum Spanning Trees and Single Linkage Cluster Analysis, 1969",
        ],
        workedExample:
            "With points (0,0), (1,1), (4,1), (6,2), (8,3) and k = 2, the shortest edges are 1.41 for P0–P1, then 2.24 for P2–P3 and P3–P4. After three merges two clusters remain, {P0,P1} and {P2,P3,P4}, and the next edge P1–P2 at 3.00 is the recorded merge distance.",
    },
};

export default module;
