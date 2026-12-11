/**
 * inverse-spanning-tree.ts – Inverse Minimum Spanning Tree (Increase Only)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a weighted graph and a target spanning tree T, find the cheapest way
 * to raise edge weights so that T becomes a minimum spanning tree. Only
 * increases are allowed and the cost is the total increase.
 *
 * The cycle property gives the exact answer. T is a minimum spanning tree if
 * and only if every non-tree edge e is at least as heavy as the heaviest edge
 * on the T-path between its endpoints. Tree edges never need to change, and
 * each non-tree edge must independently reach that path maximum. Raising it
 * exactly to the maximum is therefore both necessary and sufficient:
 *
 *   total increase = Σ over non-tree edges max(0, pathMax(e) − w(e)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · V) – a tree path walk per non-tree edge
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Target tree edges are GREEN (sorted).
 *   - The non-tree edge under review is YELLOW (comparing).
 *   - Its T-path is CYAN (path), and the heaviest path edge is PURPLE (pivot).
 *   - An edge that must be raised flashes RED (error) before its new label.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The optimum is unique in cost, though several edges may tie.
 *   - Decreasing weights is a different (harder) inverse problem.
 *   - Used to reconcile learned or noisy weights with a known topology.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type WeightedEdge = [string, string, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: WeightedEdge[];
            tree?: Array<[string, string]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: WeightedEdge[] = task.edges ?? [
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
    const treePairs: Array<[string, string]> = task.tree ?? [
        ["A", "B"],
        ["B", "C"],
        ["B", "D"],
        ["D", "E"],
        ["D", "F"],
    ];

    const nodes = makeGraphNodes(vertices);
    const weights = edgeList.map(([, , w]) => w);
    const edges = edgeList.map(([a, b], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weights[index]),
        state: "idle" as EntityState,
        directed: false,
    }));
    const key = (a: string, b: string): string => [a, b].sort().join("|");
    const treeKeys = new Set(treePairs.map(([a, b]) => key(a, b)));
    const edgeIndexByKey = new Map<string, number>();
    edgeList.forEach(([a, b], index) => {
        if (!edgeIndexByKey.has(key(a, b))) edgeIndexByKey.set(key(a, b), index);
    });

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = treeKeys.has(key(e.sourceId.slice(5), e.targetId.slice(5))) ? "sorted" : "idle";
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e, label: String(weights[Number(e.id.slice(5))]) })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    // Validate that the target is a spanning tree.
    const treeAdjacency = new Map<string, Array<[string, number]>>(
        vertices.map((v) => [v, []]),
    );
    let treeValid = treePairs.length === Math.max(0, vertices.length - 1);
    for (const [a, b] of treePairs) {
        const index = edgeIndexByKey.get(key(a, b));
        if (index === undefined) {
            treeValid = false;
            continue;
        }
        treeAdjacency.get(a)?.push([b, index]);
        treeAdjacency.get(b)?.push([a, index]);
    }
    const seen = new Set<string>();
    const stack = [vertices[0] as string];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        if (seen.has(u)) continue;
        seen.add(u);
        for (const [v] of treeAdjacency.get(u) ?? []) stack.push(v);
    }
    treeValid = treeValid && seen.size === vertices.length;

    if (!treeValid) {
        yield snap("The supplied target is not a spanning tree of the graph.", 0, {
            totalIncrease: -1,
        });
        return;
    }

    clr();
    yield snap(
        `Inverse MST: make the green tree optimal by raising non-tree weights only.`,
        0,
        { totalIncrease: 0, raised: 0 },
    );
    step += 1;

    let totalIncrease = 0;
    let raised = 0;
    for (let index = 0; index < edgeList.length; index += 1) {
        const [a, b] = edgeList[index] as WeightedEdge;
        if (treeKeys.has(key(a, b))) continue;

        clr();
        edges[index]!.state = "comparing";
        yield snap(`Examining non-tree edge ${a}–${b} of weight ${weights[index]}.`, 1, {
            totalIncrease,
            raised,
        });
        step += 1;

        // Walk the unique T-path between a and b.
        const parent = new Map<string, [string, number]>([[a, ["", -1]]]);
        const queue = [a];
        for (let i = 0; i < queue.length && !parent.has(b); i += 1) {
            const u = queue[i] as string;
            for (const [v, edgeIndex] of treeAdjacency.get(u) ?? []) {
                if (!parent.has(v)) {
                    parent.set(v, [u, edgeIndex]);
                    queue.push(v);
                }
            }
        }
        const pathEdges: number[] = [];
        const pathVertices: string[] = [b];
        let cursor = b;
        while (cursor !== a) {
            const entry = parent.get(cursor);
            if (!entry) break;
            const [prev, edgeIndex] = entry;
            pathEdges.push(edgeIndex);
            pathVertices.unshift(prev);
            cursor = prev;
        }
        for (const edgeIndex of pathEdges) edges[edgeIndex]!.state = "path";
        for (const v of pathVertices) setN(v, "path");
        yield snap(`T-path from ${a} to ${b}: ${pathVertices.join(" → ")}.`, 2, {
            totalIncrease,
            raised,
        });
        step += 1;

        let pathMax = -Infinity;
        let heaviest = -1;
        for (const edgeIndex of pathEdges) {
            if ((weights[edgeIndex] as number) > pathMax) {
                pathMax = weights[edgeIndex] as number;
                heaviest = edgeIndex;
            }
        }
        if (heaviest >= 0) edges[heaviest]!.state = "pivot";
        yield snap(`Heaviest edge on the path has weight ${pathMax}.`, 3, {
            totalIncrease,
            raised,
            pathMax,
        });
        step += 1;

        const gap = pathMax - (weights[index] as number);
        if (gap > 0) {
            weights[index] = (weights[index] as number) + gap;
            totalIncrease += gap;
            raised += 1;
            edges[index]!.state = "error";
            yield snap(
                `Raising ${a}–${b} by ${gap} to ${pathMax} keeps the tree optimal.`,
                4,
                { totalIncrease, raised },
            );
        } else {
            edges[index]!.state = "sorted";
            yield snap(`${a}–${b} already respects the path maximum.`, 4, {
                totalIncrease,
                raised,
            });
        }
        step += 1;
    }

    clr();
    yield snap(
        `No tree edge changed; the total increase is ${totalIncrease}.`,
        5,
        { totalIncrease, raised },
    );
    step += 1;

    for (const [a, b] of treePairs) {
        const index = edgeIndexByKey.get(key(a, b));
        if (index !== undefined) edges[index]!.state = "sorted";
    }
    yield snap(
        `Done: the target tree is a minimum spanning tree after raising ${raised} edge(s) by ${totalIncrease}.`,
        6,
        { totalIncrease, raised, adjusted: edgeList.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A spanning tree is minimum exactly when no non-tree edge is lighter than every edge on its tree path. For each non-tree edge, find the heaviest edge on that path and raise the non-tree edge to match it. Tree edges are left alone, so each fix is independent and the total raise is as small as possible.",
        invariants: [
            "Tree edges keep their original weights throughout.",
            "After an edge is processed, it is at least the maximum on its T-path.",
            "The accumulated increase is the sum of the individual required raises.",
        ],
        correctness:
            "The cycle property says T is a minimum spanning tree iff every non-tree edge is at least the maximum edge on its fundamental cycle. Each non-tree edge must therefore pay at least pathMax − w, and raising it exactly to pathMax satisfies the condition. Summing gives a feasible solution whose cost equals the lower bound, so it is optimal.",
        complexityRationale:
            "Each of the O(E) non-tree edges walks a tree path of at most V edges, so the time is O(E · V). The graph, tree adjacency, and weight arrays use O(V + E) space.",
        uses: [
            "Reconciling estimated network costs with a known topology",
            "Teaching inverse optimization on matroids",
            "Repairing a spanning tree after weights drift",
        ],
        references: [
            "Zhang, Liu, and Levinson, Inverse Minimum Spanning Tree Problem (1997)",
            "Ahuja and Orlin, Inverse Optimization (2001)",
        ],
        workedExample:
            "With T = {AB, BC, BD, DE, DF} the non-tree edge AC has weight 2 but its path A–B–C peaks at 4, so it is raised by 2. Edge EF has weight 3 but its path E–D–F peaks at 6, so it is raised by 3. CD and CE already exceed their path maxima. The total increase is 5.",
    },
    id: "inverse-spanning-tree",
    name: "Inverse Minimum Spanning Tree",
    category: "mst",
    complexity: { time: "O(E·V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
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
        tree: [
            ["A", "B"],
            ["B", "C"],
            ["B", "D"],
            ["D", "E"],
            ["D", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given graph G, weights w, and target spanning tree T",
        "for each edge e not in T",
        "find the T-path between the endpoints of e",
        "m ← maximum weight on that path",
        "if w(e) < m: raise w(e) to m, paying m − w(e)",
        "tree edges stay unchanged; add every raise to the total",
        "done: T is a minimum spanning tree of the adjusted weights",
    ],
};

export default module;
