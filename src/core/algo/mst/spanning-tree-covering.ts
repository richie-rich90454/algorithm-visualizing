/**
 * spanning-tree-covering.ts - Covering Edges With Spanning Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a connected undirected graph, how many spanning trees are needed so
 * that every edge appears in at least one of them? By Edmonds' matroid base
 * covering theorem, the answer for a matroid of rank r is
 *
 *     k = max over nonempty X of ceil( |X| / r(X) ),
 *
 * and for the graphic matroid r(X) = |V| - c(X), where c(X) counts the
 * connected components of the subgraph on all vertices with edge set X. The
 * theorem also says k bases always suffice, so the maximizing subset X is a
 * certificate of both the lower and the upper bound.
 *
 * This module enumerates every nonempty edge subset, evaluates the ratio, and
 * reports the maximizing subset. It is the covering dual of edge-disjoint tree
 * packing: packing asks how many trees fit inside, covering asks how many are
 * needed to reach every edge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E · (V + E)) – one union-find pass per edge subset
 *   Space: O(V + E) for the graph and the union-find array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges in the current subset are `path`; the rest are `unvisited`.
 *   - Vertices are colored by their union-find component.
 *   - The certificate subset is highlighted in the summary frame.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Edge = [string, string, number];

const COMPONENT_STATES: EntityState[] = [
    "sorted",
    "comparing",
    "highlight",
    "visited",
    "path",
    "active",
    "pivot",
    "error",
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: Edge[] } | null) ?? {};
    const edgeList: Edge[] = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 2],
        ["A", "D", 3],
        ["B", "C", 4],
        ["B", "D", 5],
        ["C", "D", 6],
        ["A", "E", 7],
    ];
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const n = vertices.length;
    const m = edgeList.length;
    const indexOf = new Map(vertices.map((name, index) => [name, index]));

    let step = 0;
    let best = 0;
    let bestMask = 0;
    let bestRatio = 0;
    let bestRank = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        mask: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        // Union-find over the whole vertex set for this subset.
        const parent = Array.from({ length: n }, (_, index) => index);
        const find = (x: number): number => {
            let root = x;
            while (parent[root] !== root) root = parent[root] ?? root;
            while (parent[x] !== root) {
                const next = parent[x] ?? root;
                parent[x] = root;
                x = next;
            }
            return root;
        };
        const union = (a: number, b: number): void => {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent[ra] = rb;
        };
        for (let index = 0; index < m; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            const [a, b] = edgeList[index] ?? [];
            if (!a || !b) continue;
            const ai = indexOf.get(a);
            const bi = indexOf.get(b);
            if (ai === undefined || bi === undefined) continue;
            union(ai, bi);
        }
        const componentOf = vertices.map((_, index) => find(index));
        const roots = [...new Set(componentOf)];

        const entities: VisualEntity[] = vertices.map((name, index) => {
            const component = roots.indexOf(componentOf[index] ?? 0);
            return {
                id: `node-${name}`,
                type: "node",
                label: name,
                value: name,
                state: COMPONENT_STATES[component % COMPONENT_STATES.length] ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "vertex", index, component },
            };
        });
        const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(weight),
            state: (mask & (1 << index)) !== 0 ? "path" : "unvisited",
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
                subset: mask,
                edgesInSubset: mask
                    .toString(2)
                    .split("")
                    .filter((bit) => bit === "1").length,
                components: roots.length,
                best,
                certificate: bestMask,
                ...extra,
            },
        };
        step += 1;
        return snapshot;
    };

    yield frame("Start with the covering bound at one and no certificate.", 0, 0);

    for (let mask = 1; mask < 1 << m; mask += 1) {
        const size = mask
            .toString(2)
            .split("")
            .filter((bit) => bit === "1").length;
        // Recompute components for the rank without reusing the frame's DSU.
        const parent = Array.from({ length: n }, (_, index) => index);
        const find = (x: number): number =>
            parent[x] === x ? x : (parent[x] = find(parent[x] ?? x));
        for (let index = 0; index < m; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            const [a, b] = edgeList[index] ?? [];
            if (!a || !b) continue;
            const ai = indexOf.get(a);
            const bi = indexOf.get(b);
            if (ai === undefined || bi === undefined) continue;
            const ra = find(ai);
            const rb = find(bi);
            if (ra !== rb) parent[ra] = rb;
        }
        const components = new Set(vertices.map((_, index) => find(index))).size;
        const rank = n - components;
        if (rank <= 0) continue;
        const ratio = size / rank;
        const ceil = Math.ceil(ratio - 1e-12);

        yield frame(`Examine subset ${mask.toString(2)} with ${size} edge(s).`, 1, mask);
        yield frame(
            `The subgraph has ${components} component(s), so its rank is ${n} - ${components} = ${rank}.`,
            2,
            mask,
            { rank, ratio },
        );
        if (ceil >= best) {
            yield frame(
                `Ratio ${size}/${rank} rounds up to ${ceil}, at least the current bound ${best}.`,
                3,
                mask,
                { rank, ratio, ceil },
            );
        }
        if (ceil > best) {
            best = ceil;
            bestMask = mask;
            bestRatio = ratio;
            bestRank = rank;
            yield frame(
                `New certificate: ${size} edges over rank ${rank} forces at least ${ceil} spanning tree(s).`,
                4,
                mask,
                { rank, ratio, ceil },
            );
        }
    }

    yield frame(
        `Certificate subset ${bestMask.toString(2)} has ${bestRatio.toFixed(3)} edges per rank, so ${best} spanning tree(s) are necessary and sufficient.`,
        5,
        bestMask,
        { rank: bestRank, ratio: bestRatio, ceil: best },
    );

    yield frame(
        `Done: this graph needs exactly ${best} spanning tree(s) to cover every edge.`,
        6,
        bestMask,
        { rank: bestRank, ratio: bestRatio, ceil: best },
    );
}

/** The Spanning Tree Covering module, registered with the engine. */
const module: AlgorithmModule = {
    id: "spanning-tree-covering",
    name: "Spanning Tree Covering",
    category: "mst",
    complexity: { time: "O(2^E·(V+E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["A", "C", 2],
            ["A", "D", 3],
            ["B", "C", 4],
            ["B", "D", 5],
            ["C", "D", 6],
            ["A", "E", 7],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and start the covering bound at one",
        "enumerate every nonempty subset of edges",
        "compute its rank as vertices minus components",
        "form the ratio of edges to rank and round it up",
        "keep the subset with the largest ratio as a certificate",
        "report the minimum number of spanning trees as that bound",
        "done: the edges are covered by that many spanning trees",
    ],
    education: {
        intuition:
            "A spanning tree can carry only V-1 edges, so a graph with many edges packed onto few vertices needs several trees to reach them all. The ratio |X| / r(X) measures exactly that pressure: X edges squeezed into a subgraph of rank r(X). The largest such ratio is the covering number, and the subset that attains it proves no smaller cover exists.",
        invariants: [
            "Every spanning tree contains V-1 edges, so each tree covers at most V-1 edges of any subset X.",
            "A cover by k trees implies |X| ≤ k·r(X) for every edge subset X.",
            "The certificate subset attains the maximum of |X| / r(X).",
        ],
        correctness:
            "For any X, each of k spanning trees contributes an acyclic subset of X of size at most r(X), so k trees cover at most k·r(X) elements of X; hence k ≥ ceil(|X|/r(X)). Edmonds' base covering theorem states that this bound is tight: if |X| ≤ k·r(X) for all X, the edges can be partitioned into k forests, and each forest extends to a spanning tree of the connected graph. Therefore the maximum ratio is exactly the minimum number of spanning trees.",
        complexityRationale:
            "There are 2^E - 1 nonempty edge subsets, and each one needs a union-find pass over at most E edges plus a scan of V vertices, giving O(2^E (V + E)) time. The graph, the union-find array, and the certificate are all linear in V + E.",
        uses: [
            "Scheduling maintenance so every link appears in some spanning layout",
            "Designing redundant network topologies with full edge coverage",
            "Teaching the dual relationship between packing and covering in matroids",
        ],
        references: [
            "Edmonds, Submodular Functions, Matroids, and Certain Polyhedra, Calgary 1970",
            "Palmer, Read, and Tarjan, Counting and Covering Spanning Trees, 1985",
            "Oxley, Matroid Theory, Oxford University Press, Chapter 12",
        ],
        workedExample:
            "For K4 plus a pendant edge at A, the six K4 edges form a subset with rank 3, so the ratio is 6/3 = 2. Two spanning trees can cover K4 (it has two edge-disjoint spanning trees), and the pendant edge is added to one of them, so the covering number is exactly 2.",
    },
};

export default module;
