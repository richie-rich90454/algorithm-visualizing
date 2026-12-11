/**
 * node-weighted-steiner-tree.ts – Node-Weighted Steiner Tree (Dreyfus-Wagner)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the node-weighted Steiner tree problem every vertex has a price and
 * every edge is free. We must pick a connected set of vertices containing all
 * terminals at minimum total vertex cost.
 *
 * The exact dynamic program indexes states by (terminal subset, root vertex):
 *
 *   dp[S][v] = cheapest connected subgraph containing v and terminals S.
 *
 * Two transitions build it. A merge joins two trees that share v, subtracting
 * v's cost once because it was counted twice. A growth step moves the root
 * along an edge and pays for the new vertex. After the merges, a Dijkstra pass
 * over the vertex graph settles the growth steps for that subset.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^|T|·V + 2^|T|·(V² + E)) – subset merges plus Dijkstra passes
 *   Space: O(2^|T|·V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terminals are PINK (highlight).
 *   - The root currently being improved is YELLOW (active).
 *   - Final tree vertices and edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for a small terminal set; exponential in |T|.
 *   - A special case of the directed Steiner tree DP after node splitting.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Choice =
    | { kind: "terminal" }
    | { kind: "merge"; sub: number }
    | { kind: "edge"; from: number };

/** Build node entities with state overrides. */
function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

/** Build undirected edge entities with state overrides keyed by pair. */
function makeEdges(
    edges: Array<[string, string]>,
    states: Map<string, EntityState> = new Map(),
): VisualEdge[] {
    return edges.map(([a, b], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: states.get(`${a}|${b}`) ?? states.get(`${b}|${a}`) ?? "idle",
        directed: false,
    }));
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string]>;
            nodeCosts?: Record<string, number>;
            terminals?: string[];
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F", "G"];
    const edges: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["A", "C"],
        ["C", "D"],
        ["B", "D"],
        ["D", "E"],
        ["E", "F"],
        ["D", "F"],
        ["F", "G"],
        ["E", "G"],
    ];
    const nodeCosts = task.nodeCosts ?? { A: 1, B: 4, C: 2, D: 3, E: 5, F: 1, G: 2 };
    const terminals = (task.terminals ?? ["A", "D", "G"]).filter((t) =>
        vertices.includes(t),
    );

    const index = new Map(vertices.map((v, i) => [v, i]));
    const cost = vertices.map((v) => nodeCosts[v] ?? 0);
    const adjacency = new Map<number, number[]>(vertices.map((_, i) => [i, []]));
    for (const [a, b] of edges) {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) {
            continue;
        }
        adjacency.get(ia)?.push(ib);
        adjacency.get(ib)?.push(ia);
    }

    const n = vertices.length;
    const k = terminals.length;
    const full = (1 << k) - 1;
    const terminalIndex = terminals.map((t) => index.get(t) as number);

    const dp: number[][] = Array.from({ length: 1 << k }, () =>
        new Array<number>(n).fill(Infinity),
    );
    const choice: Array<Array<Choice | undefined>> = Array.from({ length: 1 << k }, () =>
        new Array<Choice | undefined>(n).fill(undefined),
    );

    let step = 0;
    const treeNodes = new Set<number>();
    const treeEdges = new Set<string>();

    const snap = (
        description: string,
        line: number,
        options: {
            active?: number;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        for (const t of terminalIndex) {
            nodeStates.set(vertices[t] as string, "highlight");
        }
        for (const v of treeNodes) {
            nodeStates.set(vertices[v] as string, "sorted");
        }
        if (options.active !== undefined) {
            nodeStates.set(vertices[options.active] as string, "active");
        }
        const edgeStates = new Map<string, EntityState>();
        for (const key of treeEdges) {
            const [a, b] = key.split("-").map(Number);
            edgeStates.set(`${vertices[a as number]}|${vertices[b as number]}`, "sorted");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                terminals: k,
                vertices: n,
                ...options.meta,
            },
        };
    };

    yield snap("Read vertex prices, edges, and the terminal set.", 0, {
        meta: { costs: cost.join(",") },
    });
    step += 1;

    for (let i = 0; i < k; i += 1) {
        const v = terminalIndex[i] as number;
        dp[1 << i]![v] = cost[v] as number;
        choice[1 << i]![v] = { kind: "terminal" };
    }
    yield snap(
        `Base cases: each terminal starts a tree that pays only its own cost (${terminals.join(", ")}).`,
        1,
        { meta: { mask: 0 } },
    );
    step += 1;

    for (let mask = 1; mask <= full; mask += 1) {
        // Merge two smaller trees that share the root v.
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            const other = mask ^ sub;
            if (sub > other) {
                continue;
            }
            for (let v = 0; v < n; v += 1) {
                const merged =
                    (dp[sub]![v] as number) + (dp[other]![v] as number) - (cost[v] as number);
                if (merged < (dp[mask]![v] as number)) {
                    dp[mask]![v] = merged;
                    choice[mask]![v] = { kind: "merge", sub };
                }
            }
        }
        const bestMerge = Math.min(...(dp[mask] as number[]));
        yield snap(
            `Merge step for subset ${mask.toString(2).padStart(k, "0")}: best shared-root cost ${bestMerge === Infinity ? "∞" : bestMerge}.`,
            2,
            {
                meta: { mask, best: bestMerge === Infinity ? null : bestMerge },
            },
        );
        step += 1;

        // Dijkstra growth step over the vertex graph.
        const settled = new Array<boolean>(n).fill(false);
        for (;;) {
            let u = -1;
            let best = Infinity;
            for (let v = 0; v < n; v += 1) {
                if (!settled[v] && (dp[mask]![v] as number) < best) {
                    best = dp[mask]![v] as number;
                    u = v;
                }
            }
            if (u < 0) {
                break;
            }
            settled[u] = true;
            for (const neighbor of adjacency.get(u) ?? []) {
                const candidate = best + (cost[neighbor] as number);
                if (candidate < (dp[mask]![neighbor] as number)) {
                    dp[mask]![neighbor] = candidate;
                    choice[mask]![neighbor] = { kind: "edge", from: u };
                }
            }
        }
        const bestGrow = Math.min(...(dp[mask] as number[]));
        yield snap(
            `Grow step for subset ${mask.toString(2).padStart(k, "0")}: best rooted cost ${bestGrow === Infinity ? "∞" : bestGrow}.`,
            3,
            {
                meta: { mask, best: bestGrow === Infinity ? null : bestGrow },
            },
        );
        step += 1;
    }

    if (k === 0) {
        yield snap("No terminals: the empty tree costs 0.", 6, { meta: { cost: 0 } });
        return;
    }

    let bestRoot = 0;
    for (let v = 1; v < n; v += 1) {
        if ((dp[full]![v] as number) < (dp[full]![bestRoot] as number)) {
            bestRoot = v;
        }
    }

    const guard = new Set<string>();
    const expand = (mask: number, v: number): void => {
        const key = `${mask}|${v}`;
        if (guard.has(key)) {
            return;
        }
        guard.add(key);
        treeNodes.add(v);
        const pick = choice[mask]?.[v];
        if (!pick || pick.kind === "terminal") {
            return;
        }
        if (pick.kind === "merge") {
            expand(pick.sub, v);
            expand(mask ^ pick.sub, v);
        } else {
            treeEdges.add(`${Math.min(pick.from, v)}-${Math.max(pick.from, v)}`);
            expand(mask, pick.from);
        }
    };
    expand(full, bestRoot);

    yield snap("Expand the stored merge and growth choices into the actual tree.", 4, {
        active: bestRoot,
        meta: { root: vertices[bestRoot] },
    });
    step += 1;

    let total = 0;
    for (const v of treeNodes) {
        total += cost[v] as number;
    }
    yield snap(
        `Chosen vertices: ${[...treeNodes].map((v) => vertices[v]).join(", ")}; total vertex cost ${total}.`,
        5,
        { meta: { cost: total } },
    );
    step += 1;

    yield snap(
        `Minimum node-weighted Steiner tree connects ${terminals.join(", ")} at cost ${dp[full]![bestRoot]}.`,
        6,
        { meta: { cost: dp[full]![bestRoot] as number, done: true } },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow a tree from each terminal, then fuse trees that meet at the same vertex. Paying a vertex once is the tricky part: when two trees merge at v, v's price was counted twice, so subtract it once. After every merge, let the root slide along free edges while paying for each new vertex, which is a shortest-path computation on the current subset.",
        invariants: [
            "dp[S][v] is the cheapest connected vertex set containing v and every terminal in S.",
            "Merging at v never overcounts v because its cost is subtracted once.",
            "Growth steps only add a vertex that is not already in the tree along a shortest path.",
        ],
        correctness:
            "Any Steiner tree containing at least two terminals in S has a vertex v where two subtrees for a partition A and S−A meet, or it is a single subtree grown through an edge into v. The merge and growth transitions cover exactly these two cases, and induction on |S| shows dp[S][v] is optimal. Expanding the stored choices reconstructs a tree of that cost.",
        complexityRationale:
            "For each subset, merging enumerates sub-subsets, giving O(3^|T|·V) work, and each Dijkstra pass costs O(V² + E). The dp and choice tables hold 2^|T|·V entries each.",
        uses: [
            "Placing costly facilities or relays to connect required sites",
            "Wireless network design where towers, not links, dominate cost",
            "VLSI and circuit routing with per-layer node costs",
        ],
        references: [
            "Dreyfus and Wagner, The Steiner problem in graphs (1971)",
            "Klein and Ravi, A nearly best-possible approximation for node-weighted Steiner trees (1995)",
            "Johnson, Lenstra, and Rinnooy Kan, The complexity of the network design problem",
        ],
        workedExample:
            "Terminals A, D, G with A cheap and G cheap. Connecting A-B-C-D costs 1+4+2+3 = 10, while A-C-D costs 1+2+3 = 6. From D, D-F-G costs 3+1+2 = 6 versus D-E-G = 3+5+2 = 10. The tree A-C-D-F-G has vertex cost 1+2+3+1+2 = 9.",
    },
    id: "node-weighted-steiner-tree",
    name: "Node-Weighted Steiner Tree",
    category: "mst",
    complexity: { time: "O(3^|T|·V + 2^|T|·(V² + E))", space: "O(2^|T|·V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F", "G"],
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
            ["C", "D"],
            ["B", "D"],
            ["D", "E"],
            ["E", "F"],
            ["D", "F"],
            ["F", "G"],
            ["E", "G"],
        ],
        nodeCosts: { A: 1, B: 4, C: 2, D: 3, E: 5, F: 1, G: 2 },
        terminals: ["A", "D", "G"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: read vertex costs, edges, and terminal set T",
        "for each terminal t: dp[{t}][t] ← cost(t), all other states ← ∞",
        "for each subset S in increasing size: merge dp[A][v] + dp[S−A][v] − cost(v)",
        "relax along edges: dp[S][v] ← min(dp[S][v], dp[S][u] + cost(v))",
        "recover the tree by expanding the stored merge and edge choices",
        "sum the costs of the chosen vertices and edges",
        "return the minimum node-weighted Steiner tree connecting T",
    ],
};

export default module;
