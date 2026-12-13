/**
 * minimum-interference-spanning-tree.ts – Minimum Interference Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a wireless network a node transmits far enough to reach its farthest tree
 * neighbor, and every node inside that radius suffers interference. For a
 * spanning tree T define, for each vertex v, the radius r(v) as the heaviest
 * edge of T incident to v (0 for an isolated vertex), and the interference
 * I(v) as the number of vertices whose tree distance from v is at most r(v).
 * The total interference is the sum of I(v). Minimizing it is NP-hard, so this
 * module solves it exactly by branch and bound: grow a spanning tree edge by
 * edge, prune branches that cannot span, and score each completed tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * V^2) in the worst case
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (comparing).
 *   - Included edges are GREEN (sorted); skipped edges are RED (swapped).
 *   - The best complete tree so far is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bound is purely structural: a tree needs exactly V-1 edges.
 *   - The interference score uses tree distances, not raw edge weights.
 *   - Exhaustive search is exact but only practical on small graphs.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type EdgeTriple = [string, string, number];

interface Input {
    vertices?: string[];
    edges?: EdgeTriple[];
}

/** Union-find with rollback, so a branch can be undone in constant time. */
class RollbackDsu {
    private parent: number[];
    private size: number[];

    constructor(count: number) {
        this.parent = Array.from({ length: count }, (_, index) => index);
        this.size = Array.from({ length: count }, () => 1);
    }

    find(x: number): number {
        let root = x;
        while (this.parent[root] !== root) {
            root = this.parent[root] as number;
        }
        return root;
    }

    /** Union two sets and return a rollback function, or null if already joined. */
    union(a: number, b: number): (() => void) | null {
        let ra = this.find(a);
        let rb = this.find(b);
        if (ra === rb) {
            return null;
        }
        if ((this.size[ra] as number) < (this.size[rb] as number)) {
            [ra, rb] = [rb, ra];
        }
        this.parent[rb] = ra;
        this.size[ra] = (this.size[ra] as number) + (this.size[rb] as number);
        return () => {
            this.parent[rb] = rb;
            this.size[ra] = (this.size[ra] as number) - (this.size[rb] as number);
        };
    }
}

/** Total interference of a complete tree, or Infinity if it is not connected. */
function interference(
    vertexCount: number,
    chosen: EdgeTriple[],
    indexOf: Map<string, number>,
): number {
    if (chosen.length !== vertexCount - 1) {
        return Infinity;
    }
    if (vertexCount === 1) {
        return 1;
    }
    const adjacency = new Map<number, Array<[number, number]>>();
    for (const [u, v, w] of chosen) {
        const a = indexOf.get(u) as number;
        const b = indexOf.get(v) as number;
        const listA = adjacency.get(a) ?? [];
        listA.push([b, w]);
        adjacency.set(a, listA);
        const listB = adjacency.get(b) ?? [];
        listB.push([a, w]);
        adjacency.set(b, listB);
    }
    if (adjacency.size !== vertexCount) {
        return Infinity;
    }

    let total = 0;
    for (let source = 0; source < vertexCount; source += 1) {
        const dist = new Array<number>(vertexCount).fill(Infinity);
        dist[source] = 0;
        const stack = [source];
        while (stack.length > 0) {
            const u = stack.pop() as number;
            for (const [v, w] of adjacency.get(u) ?? []) {
                if (dist[v] === Infinity) {
                    dist[v] = (dist[u] as number) + w;
                    stack.push(v);
                }
            }
        }
        if (dist.some((d) => d === Infinity)) {
            return Infinity;
        }
        let radius = 0;
        for (const [, w] of adjacency.get(source) ?? []) {
            radius = Math.max(radius, w);
        }
        total += dist.filter((d) => d <= radius).length;
    }
    return total;
}

/** The minimum interference spanning tree generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: EdgeTriple[] = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["D", "E", 4],
        ["A", "C", 5],
        ["B", "D", 6],
    ];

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
    const visualEdges: VisualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    const indexOf = new Map(vertices.map((label, index) => [label, index]));
    const dsu = new RollbackDsu(vertices.length);
    const chosen: number[] = [];
    let bestScore = Infinity;
    let bestEdges: number[] = [];
    let stepNumber = 0;

    const snapshot = (
        description: string,
        line: number,
        current: number,
        meta: Record<string, string | number | boolean | number[]> = {},
    ): VisualFrame => {
        const included = new Set(chosen);
        const best = new Set(bestEdges);
        const treeVertices = new Set<string>();
        for (const index of chosen) {
            const edge = edgeList[index];
            if (edge) {
                treeVertices.add(edge[0]);
                treeVertices.add(edge[1]);
            }
        }
        const bestVertices = new Set<string>();
        for (const index of bestEdges) {
            const edge = edgeList[index];
            if (edge) {
                bestVertices.add(edge[0]);
                bestVertices.add(edge[1]);
            }
        }
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (bestVertices.has(label)) {
                state = "sorted";
            }
            if (treeVertices.has(label)) {
                state = "visited";
            }
            const currentEdge = edgeList[current];
            if (currentEdge && (currentEdge[0] === label || currentEdge[1] === label)) {
                state = "comparing";
            }
            return { ...node, state };
        });
        const edges = visualEdges.map((edge, index) => {
            let state: EntityState = "idle";
            if (best.has(index) && !included.has(index)) {
                state = "path";
            }
            if (included.has(index)) {
                state = "sorted";
            }
            if (index === current) {
                state = "comparing";
            }
            return { ...edge, state };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { chosen: chosen.length, best: bestScore, ...meta },
        };
    };

    yield snapshot("Start with the full weighted graph and an empty spanning tree.", 0, -1, {
        best: "inf",
    });

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (chosen.length === vertices.length - 1) {
            const score = interference(
                vertices.length,
                chosen.map((i) => edgeList[i] as EdgeTriple),
                indexOf,
            );
            yield snapshot(`Complete spanning tree scored at interference ${score}.`, 4, -1, {
                score,
            });
            if (score < bestScore) {
                bestScore = score;
                bestEdges = [...chosen];
                yield snapshot(`New best tree: interference ${bestScore}.`, 5, -1, {
                    score,
                });
            }
            return;
        }
        if (index >= edgeList.length) {
            return;
        }
        if (chosen.length + (edgeList.length - index) < vertices.length - 1) {
            yield snapshot("Not enough edges remain to span the graph – prune this branch.", 3, index);
            return;
        }

        const [u, v] = edgeList[index] as EdgeTriple;
        yield snapshot(`Consider edge ${u}-${v} (weight ${edgeList[index]?.[2]}).`, 1, index);

        const rollback = dsu.union(indexOf.get(u) as number, indexOf.get(v) as number);
        if (rollback) {
            chosen.push(index);
            yield snapshot(`Include ${u}-${v}: it joins two components.`, 2, index);
            yield* search(index + 1);
            chosen.pop();
            rollback();
        } else {
            yield snapshot(`Skip ${u}-${v}: it would close a cycle.`, 3, index);
        }

        yield snapshot(`Backtrack: explore without ${u}-${v}.`, 3, index);
        yield* search(index + 1);
    }

    yield* search(0);

    yield snapshot(
        `Done: minimum interference is ${bestScore} using edges ${bestEdges
            .map((index) => `${
                (edgeList[index] as EdgeTriple)[0]
            }-${(edgeList[index] as EdgeTriple)[1]}`)
            .join(", ")}.`,
        6,
        -1,
        { best: bestScore, edges: bestEdges },
    );
}

/** The minimum interference spanning tree module. */
const module: AlgorithmModule = {
    id: "minimum-interference-spanning-tree",
    name: "Minimum Interference Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^E * V^2)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "E", 4],
            ["A", "C", 5],
            ["B", "D", 6],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the full weighted graph and an empty tree",
        "consider the next edge in a fixed order",
        "include it if it joins two different components",
        "skip it if it would close a cycle or cannot complete a tree",
        "when a spanning tree is complete, score its interference",
        "keep the tree with the lowest score found so far",
        "done: the best complete tree minimizes total interference",
    ],
    education: {
        intuition:
            "In a wireless spanning tree each node transmits as far as its farthest tree neighbor. Every node within that radius is interfered with, so a tree with one very long edge can disturb many nodes even if its total weight is small. The interference score counts those disturbed nodes, and branch and bound searches the exponential set of spanning trees for the minimum.",
        invariants: [
            "The chosen edges always form a forest.",
            "A completed candidate has exactly V-1 edges and connects all vertices.",
            "The best score never increases as branches are explored.",
        ],
        correctness:
            "Branch and bound enumerates every spanning tree: each edge is either included (when it joins two components) or excluded, and the only pruning rule removes branches that cannot reach V-1 edges. Every completed candidate is therefore a spanning tree, every spanning tree is reached once, and the running minimum over all of them is the true optimum. The interference computation itself sums, for each vertex, the count of vertices within its heaviest incident edge distance, exactly matching the definition.",
        complexityRationale:
            "There are at most 2^E subsets of edges and each completed tree costs O(V^2) to score (V tree traversals of O(V)), so the worst case is O(2^E V^2). Structural pruning helps on sparse graphs but does not change the bound. Storage is the graph plus the recursion stack, O(V + E).",
        uses: [
            "Wireless sensor and mesh network topology design",
            "Reducing radio interference in broadcast tree construction",
            "Any setting where a spanning tree's worst local reach matters more than total length",
        ],
        references: [
            "Burkhart, von Rickenbach, Wattenhofer, Zollinger, Does Topology Control Reduce Interference?, MobiHoc 2004",
            "Kompella, Wieselthier, Ephremides, A simple and efficient algorithm for minimum interference spanning tree, 2004",
        ],
        workedExample:
            "On a path A-B-C with weights 1 and 1: r(A)=1, r(B)=1, r(C)=1. Distances are 0,1,2 from A, so I(A)=2 (A and B), I(B)=3 (all within 1? B is 1 from A and C), I(C)=2. Total 7. If the path used weights 1 and 10 instead, r(B)=10 and r(C)=10, so I(B)=3 and I(C)=3, raising the total even though the edge count is the same.",
    },
};

export default module;
