/**
 * group-steiner-tree.ts – Group Steiner Tree (Exact DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Connects at least one vertex from each of several groups with a minimum-weight
 * subtree. With a single vertex per group this is the classic Steiner tree; with
 * whole groups it models queries where any member of a set satisfies a demand.
 *
 * The exact algorithm is Dreyfus-Wagner with a group mask. Let dp[mask][v] be
 * the cheapest tree that contains v and touches every group in mask. A tree can
 * either branch at v into two trees (a submask merge) or extend from a cheaper
 * vertex along one edge (a shortest-path relaxation). Group members seed their
 * group bit with cost 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^g · V + 2^g · (V + E) log V) for g groups
 *   Space: O(2^g · V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices reachable in the current mask are ORANGE (visited).
 *   - The vertex being settled is YELLOW (comparing).
 *   - Relaxed edges are BLUE (active); the final tree is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for any positive edge weights.
 *   - Exponential in the number of groups, practical for a handful.
 *   - Reduces to ordinary Steiner tree when every group is a singleton.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    groups?: string[][];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 2],
        ["B", "C", 3],
        ["A", "C", 5],
        ["C", "D", 2],
        ["B", "D", 6],
        ["D", "E", 4],
        ["D", "F", 1],
        ["E", "F", 2],
    ];
    const groups = (task.groups ?? [["A", "B"], ["E"], ["F"]]).filter((g) => g.length > 0);
    const n = vertices.length;
    const g = groups.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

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
    const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));
    const adj: Array<Array<[number, number]>> = Array.from({ length: n }, () => []);
    edgeList.forEach(([u, v, w], i) => {
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined) return;
        adj[a]!.push([b, i]);
        adj[b]!.push([a, i]);
    });
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        nodeStates: Map<number, EntityState>,
        edgeStates: Map<number, EntityState>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node, i) => ({
                ...node,
                state: nodeStates.get(i) ?? "unvisited",
            })),
            edges: edges.map((edge, i) => ({ ...edge, state: edgeStates.get(i) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    if (n === 0 || g === 0) {
        yield snap("No vertices or no groups – nothing to connect.", 0, new Map(), new Map());
        return;
    }

    const full = (1 << g) - 1;
    const dp: number[][] = Array.from({ length: 1 << g }, () => Array<number>(n).fill(Infinity));
    const split: number[][] = Array.from({ length: 1 << g }, () => Array<number>(n).fill(-1));
    const parent: number[][] = Array.from({ length: 1 << g }, () => Array<number>(n).fill(-1));

    const initStates = new Map<number, EntityState>();
    for (let gi = 0; gi < g; gi += 1) {
        for (const member of groups[gi] ?? []) {
            const vi = index.get(member);
            if (vi === undefined) continue;
            dp[1 << gi]![vi] = 0;
            initStates.set(vi, "sorted");
        }
    }
    yield snap(
        `Seed each group mask: a member of group ${groups.map((grp, i) => `${i}{${grp.join(",")}}`).join(" ")} costs 0.`,
        0,
        initStates,
        new Map(),
        { groups: g, cost: 0 },
    );

    for (let mask = 1; mask <= full; mask += 1) {
        const row = dp[mask] as number[];
        const maskStates = new Map<number, EntityState>();
        for (let v = 0; v < n; v += 1) {
            if (Number.isFinite(row[v])) maskStates.set(v, "visited");
        }
        yield snap(
            `Process group mask ${mask.toString(2).padStart(g, "0")}.`,
            1,
            maskStates,
            new Map(),
            { mask },
        );

        let mergeExample: { v: number; value: number; part: number } | null = null;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            const rest = mask ^ sub;
            if (rest === 0) continue;
            for (let v = 0; v < n; v += 1) {
                const candidate = (dp[sub]![v] as number) + (dp[rest]![v] as number);
                if (candidate < (row[v] as number)) {
                    row[v] = candidate;
                    split[mask]![v] = sub;
                    mergeExample = { v, value: candidate, part: sub };
                }
            }
        }
        if (mergeExample) {
            const ex = mergeExample as { v: number; value: number; part: number };
            const ms = new Map<number, EntityState>(maskStates);
            ms.set(ex.v, "comparing");
            yield snap(
                `Merge at ${vertices[ex.v]}: mask ${ex.part} plus ${mask ^ ex.part} costs ${ex.value}.`,
                2,
                ms,
                new Map(),
                { mask, cost: ex.value },
            );
        }

        const inQueue = new Set<number>(
            [...Array(n).keys()].filter((v) => Number.isFinite(row[v])),
        );
        const done = new Set<number>();
        while (inQueue.size > 0) {
            let u = -1;
            for (const v of inQueue) {
                if (
                    u === -1 ||
                    (row[v] as number) < (row[u] as number) ||
                    ((row[v] as number) === (row[u] as number) && v < u)
                ) {
                    u = v;
                }
            }
            if (u === -1) break;
            inQueue.delete(u);
            done.add(u);
            const popStates = new Map<number, EntityState>(maskStates);
            for (const v of done) popStates.set(v, "visited");
            popStates.set(u, "comparing");
            yield snap(
                `Settle ${vertices[u]} at distance ${row[u]} for this mask.`,
                3,
                popStates,
                new Map(),
                { mask, vertex: vertices[u], distance: row[u] },
            );
            for (const [v, edgeIndex] of adj[u] ?? []) {
                const w = Math.max(0, edgeList[edgeIndex]?.[2] ?? 0);
                const nd = (row[u] as number) + w;
                if (nd < (row[v] as number)) {
                    row[v] = nd;
                    parent[mask]![v] = u;
                    inQueue.add(v);
                    const rs = new Map<number, EntityState>(maskStates);
                    rs.set(v, "visited");
                    rs.set(u, "comparing");
                    const es = new Map<number, EntityState>();
                    es.set(edgeIndex, "active");
                    yield snap(
                        `Relax ${vertices[u]} → ${vertices[v]}: distance becomes ${nd}.`,
                        3,
                        rs,
                        es,
                        { mask, vertex: vertices[v], distance: nd },
                    );
                }
            }
        }
    }

    let root = 0;
    for (let v = 1; v < n; v += 1) {
        if ((dp[full]![v] as number) < (dp[full]![root] as number)) root = v;
    }
    const cost = dp[full]![root] as number;

    const usedVertices = new Set<number>();
    const usedEdges = new Set<string>();
    const stack: Array<[number, number]> = [[full, root]];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const [mask, v] = stack.pop() as [number, number];
        const key = `${mask}|${v}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const s = split[mask]![v] ?? -1;
        if (s !== -1) {
            stack.push([s, v]);
            stack.push([mask ^ s, v]);
            continue;
        }
        const p = parent[mask]![v] ?? -1;
        if (p !== -1) {
            usedVertices.add(v);
            usedVertices.add(p);
            usedEdges.add(v < p ? `${v}-${p}` : `${p}-${v}`);
            stack.push([mask, p]);
        } else {
            usedVertices.add(v);
        }
    }

    const finalNodeStates = new Map<number, EntityState>();
    for (const v of usedVertices) finalNodeStates.set(v, "path");
    const finalEdgeStates = new Map<number, EntityState>();
    edgeList.forEach(([u, v], i) => {
        const a = index.get(u) ?? -1;
        const b = index.get(v) ?? -1;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (usedEdges.has(key)) finalEdgeStates.set(i, "path");
    });

    yield snap(
        Number.isFinite(cost)
            ? `Lightest subgraph touching every group costs ${cost}, rooted at ${vertices[root]}.`
            : `No connected subgraph touches every group.`,
        4,
        finalNodeStates,
        finalEdgeStates,
        { cost: Number.isFinite(cost) ? cost : -1 },
    );

    yield snap(
        Number.isFinite(cost)
            ? `Done: ${usedEdges.size} tree edges connect ${usedVertices.size} vertices and hit all ${g} groups.`
            : `Done: the groups cannot be connected in this graph.`,
        5,
        finalNodeStates,
        finalEdgeStates,
        {
            cost: Number.isFinite(cost) ? cost : -1,
            treeEdges: [...usedEdges].map((e) => {
                const [a, b] = e.split("-").map(Number) as [number, number];
                return `${vertices[a]}-${vertices[b]}`;
            }),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow trees and combine them. A mask records which groups are already satisfied, and a vertex records where the tree is rooted. Two trees rooted at the same vertex can merge, and a tree can slide along an edge to a cheaper root.",
        invariants: [
            "dp[mask][v] is an upper bound on the cheapest tree touching mask and containing v.",
            "Every merge combines two disjoint group masks.",
            "Dijkstra only moves a finished mask along edges, never changing the mask.",
        ],
        correctness:
            "Take an optimal tree for mask rooted at v. If v is a branching point it splits into two subtrees with disjoint group sets, which the merge step considers. Otherwise one edge leaves v toward the rest of the tree, which the shortest-path step follows. Induction on the mask size and on the path length shows dp[full][v] equals the optimum for each v, so the minimum over v is the group Steiner optimum.",
        complexityRationale:
            "Each mask is split into all submasks, summing to O(3^g) pairs, and each pair scans V vertices. Every mask also runs one Dijkstra costing O((V + E) log V). The table has 2^g · V entries.",
        uses: [
            "Connecting sensor groups or multicast members",
            "VLSI and network design with interchangeable terminals",
            "Query planning where any member of a set can serve a demand",
        ],
        references: [
            "Dreyfus and Wagner, The Steiner problem in graphs (1971)",
            "Reich and Widmayer, Beyond Steiner's problem: a VLSI oriented generalization (1990)",
        ],
        workedExample:
            "Groups {A,B}, {E}, {F} on the graph with A-B 2, B-C 3, C-D 2, D-F 1, E-F 2 connect B-C-D-F-E for 3+2+1+2 = 8, beating every route that starts from A.",
    },
    id: "group-steiner-tree",
    name: "Group Steiner Tree",
    category: "mst",
    complexity: { time: "O(3^g · V + 2^g · (V + E) log V)", space: "O(2^g · V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 2],
            ["B", "C", 3],
            ["A", "C", 5],
            ["C", "D", 2],
            ["B", "D", 6],
            ["D", "E", 4],
            ["D", "F", 1],
            ["E", "F", 2],
        ],
        groups: [["A", "B"], ["E"], ["F"]],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize dp[1≪g][x] ← 0 for every member x of group g",
        "for each nonempty group mask in increasing order",
        "  merge: dp[mask][v] ← min(dp[mask][v], dp[part][v] + dp[rest][v])",
        "  run Dijkstra to propagate dp[mask] along the edges",
        "answer ← min over vertices v of dp[all groups][v]",
        "done: answer is the lightest connected subgraph touching every group",
    ],
};

export default module;
