/**
 * external-memory-mst.ts – External-Memory Kruskal
 *
 * When the edge set does not fit in memory, Kruskal still works if the edges
 * arrive in sorted order. This module models the external-memory pipeline:
 * the edge stream is cut into runs of M edges, each run is sorted in memory,
 * and a k-way merge produces one globally sorted stream. A union-find then
 * accepts an edge exactly when its endpoints lie in different components.
 * The result is the same minimum spanning tree as in-memory Kruskal, with
 * sequential I/O instead of random access.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) comparisons plus O(E) union-find operations
 *   Space: O(V + M) beyond the input
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Graph vertices are nodes and weighted edges are drawn between them.
 *   - The edge leaving the merge is YELLOW (comparing).
 *   - Accepted edges turn GREEN (sorted); rejected edges turn RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The merge emits edges in nondecreasing weight.
 *   - Union-find accepts exactly V - 1 edges for a connected graph.
 *   - Run size M trades memory for the number of merge streams.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ExternalMstInput {
    edges?: Array<[string, string, number]>;
    vertices?: string[];
    runSize?: number;
}

class UnionFind {
    private parent = new Map<string, string>();
    private rank = new Map<string, number>();

    find(x: string): string {
        if (!this.parent.has(x)) {
            this.parent.set(x, x);
            this.rank.set(x, 0);
        }
        let root = x;
        while (this.parent.get(root) !== root) {
            root = this.parent.get(root) ?? root;
        }
        let cursor = x;
        while (cursor !== root) {
            const next = this.parent.get(cursor) ?? root;
            this.parent.set(cursor, root);
            cursor = next;
        }
        return root;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) return false;
        const rankA = this.rank.get(ra) ?? 0;
        const rankB = this.rank.get(rb) ?? 0;
        if (rankA < rankB) {
            this.parent.set(ra, rb);
        } else if (rankA > rankB) {
            this.parent.set(rb, ra);
        } else {
            this.parent.set(rb, ra);
            this.rank.set(ra, rankA + 1);
        }
        return true;
    }
}

/** The External-Memory Kruskal generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExternalMstInput | null) ?? {};
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const runSize = Math.max(1, Math.trunc(task.runSize ?? 3));

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const accepted: number[] = [];
    const rejected = new Set<number>();
    let current: number | null = null;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const visualEdges = edges.map((edge, index) => ({
            ...edge,
            state:
                index === current
                    ? ("comparing" as const)
                    : accepted.includes(index)
                      ? ("sorted" as const)
                      : rejected.has(index)
                        ? ("swapped" as const)
                        : ("idle" as const),
        }));
        const totalWeight = accepted.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                runs: Math.ceil(edgeList.length / runSize),
                runSize,
                accepted: accepted.length,
                rejected: rejected.size,
                totalWeight,
                ...extra,
            },
        };
    };

    yield frame(`External-memory MST over ${edgeList.length} edges with run size ${runSize}.`, 0);
    step += 1;

    const runs: number[][] = [];
    for (let start = 0; start < edgeList.length; start += runSize) {
        const run = edgeList
            .map((_, index) => index)
            .slice(start, start + runSize)
            .sort((a, b) => {
                const wa = edgeList[a]?.[2] ?? 0;
                const wb = edgeList[b]?.[2] ?? 0;
                return wa - wb || a - b;
            });
        runs.push(run);
        current = null;
        yield frame(
            `Sorted run ${runs.length - 1}: [${run.map((index) => `${edgeList[index]?.[0]}–${edgeList[index]?.[1]}(${edgeList[index]?.[2]})`).join(", ")}].`,
            1,
            { run: runs.length - 1 },
        );
        step += 1;
    }

    yield frame(`Opened a ${runs.length}-way merge over the sorted runs.`, 2);
    step += 1;

    const pointers = new Array<number>(runs.length).fill(0);
    const uf = new UnionFind();
    let merged = 0;

    for (;;) {
        let bestRun = -1;
        let bestEdge = -1;
        for (let r = 0; r < runs.length; r += 1) {
            const pointer = pointers[r] ?? 0;
            const candidate = runs[r]?.[pointer];
            if (candidate === undefined) continue;
            if (
                bestEdge === -1 ||
                (edgeList[candidate]?.[2] ?? 0) < (edgeList[bestEdge]?.[2] ?? 0) ||
                ((edgeList[candidate]?.[2] ?? 0) === (edgeList[bestEdge]?.[2] ?? 0) &&
                    candidate < bestEdge)
            ) {
                bestRun = r;
                bestEdge = candidate;
            }
        }
        if (bestEdge === -1) break;
        pointers[bestRun] = (pointers[bestRun] ?? 0) + 1;
        merged += 1;
        current = bestEdge;
        const [u, v, weight] = edgeList[bestEdge] ?? ["", "", 0];
        yield frame(`Merge yields ${u}–${v} (weight ${weight}).`, 2, { merged });
        step += 1;

        if (uf.union(u, v)) {
            accepted.push(bestEdge);
            yield frame(`Accepted ${u}–${v}; the two endpoints are now connected.`, 3, {
                merged,
                edge: `${u}–${v}`,
            });
            step += 1;
        } else {
            rejected.add(bestEdge);
            yield frame(`Rejected ${u}–${v}; it would close a cycle.`, 4, {
                merged,
                edge: `${u}–${v}`,
            });
            step += 1;
        }
    }

    current = null;
    yield frame(`All ${merged} edges consumed from the merge.`, 5);
    step += 1;

    const totalWeight = accepted.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
    yield frame(`Done – ${accepted.length} edges with total weight ${totalWeight}.`, 6, {
        totalWeight,
    });
}

/** The External-Memory MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "external-memory-mst",
    name: "External-Memory MST (Kruskal)",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V + M)" },
    defaultInput: {
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
        vertices: ["A", "B", "C", "D", "E", "F"],
        runSize: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "split the edge stream into runs of M edges and sort each run",
        "open a k-way merge over the sorted runs",
        "take the lightest remaining edge u–v from the merge",
        "if u and v are in different components: add the edge and union them",
        "otherwise discard the edge because it closes a cycle",
        "repeat until every edge has been consumed",
        "done: the accepted edges form a minimum spanning tree",
    ],
    education: {
        intuition:
            "Kruskal only needs edges in nondecreasing weight order. External memory provides that order cheaply: sort small chunks that fit in memory, then merge the sorted chunks sequentially. The union-find structure stays small, one entry per vertex, so the random-access part of the computation is independent of the edge volume.",
        invariants: [
            "Every edge emitted by the merge is at least as heavy as the previous one.",
            "Accepted edges form a forest, never a cycle.",
            "At every step the accepted forest is a subset of some minimum spanning tree.",
        ],
        correctness:
            "The merge produces the same globally sorted edge order as an in-memory sort. Kruskal's cut argument then applies unchanged: the lightest edge joining two components is safe to add, and skipping an edge whose endpoints are already connected cannot raise the final weight. When the stream ends the forest is spanning, hence minimum.",
        complexityRationale:
            "Sorting the runs costs O(E log M) and the k-way merge O(E log(E/M)) comparisons, for O(E log E) overall. Union-find with path compression and union by rank is nearly linear. Only one run and the merge frontier must be resident, O(M), plus the O(V) union-find, so space is O(V + M) beyond the input stream.",
        uses: [
            "Building spanning trees for graphs stored on disk",
            "Clustering billions of records with single-linkage semantics",
            "Distributed data pipelines where edges arrive as sorted partitions",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph and the Traveling Salesman Problem, 1956",
            "Aggarwal and Vitter, The Input/Output Complexity of Sorting and Related Problems, CACM 1988",
        ],
        workedExample:
            "Edges with weights 4, 2, 1, 5, 8, 10, 2, 6, 3 and run size 3 become sorted runs [1,2,4], [5,8,10], [2,3,6]. The merge emits 1, 2, 2, 3, 4, 5, 6, 8, 10. Union-find accepts the first five edges that connect new components, rejecting 8 and 10 once all six vertices are connected, for a total weight of 17.",
    },
};

export default module;
