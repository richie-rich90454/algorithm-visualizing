/**
 * maximum-leaf-spanning-tree.ts – Maximum Leaf Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Among all spanning trees of an undirected graph, find one with as many
 * leaves (degree-1 vertices) as possible. The key equivalence is with the
 * minimum connected dominating set (CDS):
 *
 *   - In any spanning tree with L leaves, the non-leaf vertices are connected
 *     and dominate every leaf, so they form a CDS of size n − L.
 *   - Any CDS S yields a spanning tree with at least n − |S| leaves: take a
 *     spanning tree of G[S] and attach every outside vertex as a leaf.
 *
 * Hence maximizing leaves equals minimizing |S| over connected dominating
 * sets. The algorithm enumerates vertex subsets by increasing size and takes
 * the first one that is connected and dominating.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V · (V + E)) worst case – exact exponential search
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate dominating set is BLUE (active).
 *   - Dominated vertices are GREY (visited).
 *   - The final tree edges are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type E = [string, string];

/** The Maximum Leaf Spanning Tree generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: E[] } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: E[] = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["B", "D"],
        ["C", "E"],
        ["D", "F"],
        ["E", "F"],
        ["B", "C"],
    ];
    const n = vertices.length;
    const index = new Map<string, number>();
    vertices.forEach((v, i) => index.set(v, i));

    const adjacency: Array<Array<{ to: number; edge: number }>> = vertices.map(() => []);
    edgeList.forEach(([u, v], edge) => {
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined || a === b) {
            return;
        }
        adjacency[a]!.push({ to: b, edge });
        adjacency[b]!.push({ to: a, edge });
    });

    const nodes = makeGraphNodes(vertices);
    let step = 0;
    let frameBudget = 220;

    const frame = (
        description: string,
        codeLineNumber: number,
        candidate: Set<number>,
        dominated: Set<number>,
        treeEdges: Set<number>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const nodeState = (i: number): EntityState => {
            if (candidate.has(i)) return "active";
            if (dominated.has(i)) return "visited";
            return "unvisited";
        };
        const edges: VisualEdge[] = edgeList.map(([u, v], i) => ({
            id: `edge-${i}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: treeEdges.has(i) ? "sorted" : "idle",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities: nodes.map((node, i) => ({ ...node, state: nodeState(i) })),
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield frame(
        `Maximum leaf spanning tree on ${n} vertices, ${edgeList.length} edges.`,
        0,
        new Set(),
        new Set(),
        new Set(),
        { vertices: n, edges: edgeList.length },
    );

    if (n === 0) {
        yield frame(
            "No vertices – the empty tree has no leaves.",
            1,
            new Set(),
            new Set(),
            new Set(),
            {
                leaves: 0,
            },
        );
        return;
    }

    /** True when the induced subgraph on S is connected. */
    const connected = (S: number[]): boolean => {
        if (S.length === 0) return false;
        const members = new Set(S);
        const seen = new Set<number>([S[0] as number]);
        const stack = [S[0] as number];
        while (stack.length > 0) {
            const u = stack.pop() as number;
            for (const { to } of adjacency[u] ?? []) {
                if (members.has(to) && !seen.has(to)) {
                    seen.add(to);
                    stack.push(to);
                }
            }
        }
        return seen.size === S.length;
    };

    /** True when every vertex outside S has a neighbor in S. */
    const dominates = (S: number[]): boolean => {
        const members = new Set(S);
        for (let v = 0; v < n; v += 1) {
            if (members.has(v)) continue;
            if (!(adjacency[v] ?? []).some(({ to }) => members.has(to))) return false;
        }
        return true;
    };

    // Visit subsets in order of increasing size, then numeric mask.
    const masks = Array.from({ length: (1 << n) - 1 }, (_, i) => i + 1).sort(
        (a, b) => popcount(a) - popcount(b) || a - b,
    );

    let cds: number[] | null = null;
    for (const mask of masks) {
        const S: number[] = [];
        for (let v = 0; v < n; v += 1) if (mask & (1 << v)) S.push(v);
        const isConnected = connected(S);
        const isDominating = dominates(S);
        if (frameBudget > 0) {
            frameBudget -= 1;
            const dominated = new Set<number>();
            const members = new Set(S);
            for (let v = 0; v < n; v += 1) {
                if (members.has(v) || (adjacency[v] ?? []).some(({ to }) => members.has(to))) {
                    dominated.add(v);
                }
            }
            yield frame(
                `S={${S.map((v) => vertices[v]).join(",")}}: G[S] connected = ${isConnected}.`,
                1,
                members,
                dominated,
                new Set(),
                { size: S.length, connected: isConnected },
            );
            yield frame(
                `S={${S.map((v) => vertices[v]).join(",")}}: every outside vertex dominated = ${isDominating}.`,
                2,
                members,
                dominated,
                new Set(),
                { size: S.length, dominating: isDominating },
            );
        }
        if (isConnected && isDominating) {
            cds = S;
            break;
        }
    }

    if (!cds) {
        yield frame(
            "The graph is disconnected – no spanning tree exists.",
            3,
            new Set(),
            new Set(),
            new Set(),
            {
                leaves: 0,
            },
        );
        return;
    }

    yield frame(
        `First S passing both tests: {${cds.map((v) => vertices[v]).join(",")}} is a minimum connected dominating set.`,
        3,
        new Set(cds),
        new Set(),
        new Set(),
        { size: cds.length, connected: true, dominating: true },
    );

    // Build the witness tree: spanning tree of G[S], then attach the rest.
    const inS = new Set(cds);
    const treeEdges = new Set<number>();
    if (cds.length > 0) {
        const seen = new Set<number>([cds[0] as number]);
        const stack = [cds[0] as number];
        while (stack.length > 0) {
            const u = stack.pop() as number;
            for (const { to, edge } of adjacency[u] ?? []) {
                if (inS.has(to) && !seen.has(to)) {
                    seen.add(to);
                    treeEdges.add(edge);
                    stack.push(to);
                }
            }
        }
    }
    for (let v = 0; v < n; v += 1) {
        if (inS.has(v)) continue;
        const link = (adjacency[v] ?? []).find(({ to }) => inS.has(to));
        if (link) {
            treeEdges.add(link.edge);
        }
    }

    const degree = new Array<number>(n).fill(0);
    for (const edge of treeEdges) {
        const [u, v] = edgeList[edge] as E;
        const a = index.get(u);
        const b = index.get(v);
        if (a !== undefined) degree[a] = (degree[a] ?? 0) + 1;
        if (b !== undefined) degree[b] = (degree[b] ?? 0) + 1;
    }
    const leaves = degree.filter((d) => d === 1).length;

    yield frame(
        `Build a spanning tree inside S and attach each outside vertex as a leaf: ${treeEdges.size} tree edge(s).`,
        4,
        inS,
        new Set(),
        treeEdges,
        { treeEdges: [...treeEdges], treeSize: treeEdges.size },
    );

    yield frame(
        `Maximum leaf spanning tree: dominating set {${cds.map((v) => vertices[v]).join(",")}} of size ${cds.length} → ${leaves} leaves.`,
        5,
        inS,
        new Set(),
        treeEdges,
        {
            leaves,
            dominatingSet: cds.map((v) => vertices[v]),
            treeEdges: [...treeEdges],
            treeSize: treeEdges.size,
        },
    );
}

/** Number of set bits in a non-negative integer. */
function popcount(x: number): number {
    let count = 0;
    let value = x;
    while (value > 0) {
        count += value & 1;
        value >>= 1;
    }
    return count;
}

/** The Maximum Leaf Spanning Tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-leaf-spanning-tree",
    name: "Maximum Leaf Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^V (V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
            ["C", "E"],
            ["D", "F"],
            ["E", "F"],
            ["B", "C"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "enumerate vertex subsets S in increasing size",
        "check that the induced subgraph G[S] is connected",
        "check that every vertex outside S has a neighbor in S",
        "the first S passing both tests is a minimum connected dominating set",
        "build a spanning tree of G[S] and attach each outside vertex to S",
        "done: the tree has n - |S| leaves, the maximum possible",
    ],
    education: {
        intuition:
            "Leaves hang off the rest of the tree, and the internal vertices of a spanning tree are always connected and touch every leaf. So the leaves we can save are exactly the vertices we can leave out of a connected dominating set. Shrinking that set to its minimum size maximizes the leaves.",
        invariants: [
            "Every subset S is tested for both connectivity and domination before being accepted.",
            "Subsets are visited in nondecreasing size, so the first accepted S has minimum size.",
            "The witness tree uses only edges with both endpoints available: a spanning tree inside S plus one attachment per outside vertex.",
            "For n ≥ 3, any spanning tree with L leaves has a CDS of size n − L, so L ≤ n − min|S|.",
        ],
        correctness:
            "For any spanning tree with L leaves, its non-leaf vertices are connected (deleting leaves from a tree leaves a connected subtree) and dominate the leaves, giving a CDS of size n − L; hence min|S| ≤ n − L and L ≤ n − min|S|. Conversely a CDS S yields a spanning tree with at least n − |S| leaves by attaching every outside vertex as a leaf, so the maximum L is at least n − min|S|. The two bounds meet, and the algorithm returns the minimum CDS by exhaustive increasing-size search, so its reported leaf count is optimal.",
        complexityRationale:
            "There are 2^V − 1 nonempty subsets. Testing connectivity and domination costs O(V + E) each, giving O(2^V (V + E)) time. The graph and the current subset use O(V + E) space.",
        uses: [
            "Designing broadcast and sensor networks with many cheap leaves",
            "Approximating the minimum connected dominating set in ad hoc networks",
            "Backbone selection in wireless mesh routing",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability, maximum leaf spanning tree entry (1979)",
            "Guha and Khuller, Approximation Algorithms for Connected Dominating Sets, Algorithmica (1998)",
        ],
        workedExample:
            "On a star with center B and leaves A, C, D, the set {B} is connected and dominates everything, so n − |S| = 3 leaves is achievable, and indeed the star is the spanning tree with the most leaves. On a path A–B–C–D the minimum CDS is {B, C}, giving 2 leaves, which is exactly the path's leaf count.",
    },
};

export default module;
