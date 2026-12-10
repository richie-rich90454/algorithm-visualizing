/**
 * constrained-mst.ts - Minimum Spanning Tree with Forced and Forbidden Edges
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sometimes a spanning tree must contain certain edges (contract them) and must
 * avoid others (delete them). If the forced edges form a cycle, or an edge is
 * both forced and forbidden, or the remaining graph disconnects, no feasible
 * tree exists. Otherwise Kruskal on the contracted graph solves the problem
 * exactly: forcing an edge is a contraction and forbidding one is a deletion,
 * and both operations preserve the cut property.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) dominated by sorting
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Forced edges are CYAN (path); forbidden edges are RED (error).
 *   - The edge under consideration is YELLOW (comparing).
 *   - Accepted edges turn GREEN (sorted); rejected edges turn ORANGE.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    forced?: Array<[string, string]>;
    forbidden?: Array<[string, string]>;
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["C", "D", 3],
    ["D", "E", 4],
    ["A", "C", 5],
    ["B", "D", 6],
    ["A", "E", 7],
];
const DEFAULT_FORCED: Array<[string, string]> = [["A", "B"]];
const DEFAULT_FORBIDDEN: Array<[string, string]> = [["C", "D"]];

function keyOf(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function makeDsu(): { find: (x: string) => string; union: (a: string, b: string) => boolean } {
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        if (!parent.has(x)) parent.set(x, x);
        let root = parent.get(x) as string;
        if (root !== x) {
            root = find(root);
            parent.set(x, root);
        }
        return root;
    };
    const union = (a: string, b: string): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent.set(ra, rb);
        return true;
    };
    return { find, union };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const edgeList = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const vertices =
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices
            : [...new Set(edgeList.flatMap(([a, b]) => [a, b]))];
    const forced = Array.isArray(task.forced) ? task.forced : DEFAULT_FORCED;
    const forbidden = Array.isArray(task.forbidden) ? task.forbidden : DEFAULT_FORBIDDEN;
    const forcedKeys = new Set(forced.map(([a, b]) => keyOf(a, b)));
    const forbiddenKeys = new Set(forbidden.map(([a, b]) => keyOf(a, b)));

    const nodes: VisualEntity[] = vertices.map((v) => ({
        id: `node-${v}`,
        type: "node" as const,
        label: v,
        value: v,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label: v },
    }));
    const edges: VisualEdge[] = edgeList.map(([a, b, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(w),
        state: forcedKeys.has(keyOf(a, b)) ? "path" : forbiddenKeys.has(keyOf(a, b)) ? "error" : "idle",
        directed: false,
    }));

    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<number, EntityState>();
    let step = 0;
    let accepted: number[] = [];
    let weight = 0;
    let feasible = true;

    const frame = (description: string, codeLineNumber: number): VisualFrame => {
        const stepNumber = step;
        step += 1;
        return {
            stepNumber,
            entities: nodes.map((node) => ({
                ...node,
                state: nodeState.get(node.id) ?? "unvisited",
                metadata: { ...node.metadata },
            })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: edgeState.get(index) ?? edge.state,
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                accepted: accepted.length,
                weight,
                feasible,
                chosen: accepted.map((i) => `${edgeList[i]?.[0]}-${edgeList[i]?.[1]}`),
            },
        };
    };

    yield frame(
        `Constrained MST on ${vertices.length} vertices and ${edgeList.length} edges with ${forced.length} forced and ${forbidden.length} forbidden.`,
        0,
    );

    const forcedIndices = forced.map(([a, b]) =>
        edgeList.findIndex(([x, y]) => keyOf(x, y) === keyOf(a, b)),
    );
    const forcedDsu = makeDsu();
    let forcedOk = true;
    for (let i = 0; i < forced.length; i += 1) {
        const index = forcedIndices[i] as number;
        const [a, b] = forced[i] as [string, string];
        if (index < 0) {
            forcedOk = false;
            yield frame(`Forced edge ${a}-${b} is not in the graph, so no solution exists.`, 1);
            break;
        }
        edgeState.set(index, "path");
        if (!forcedDsu.union(a, b)) {
            forcedOk = false;
            edgeState.set(index, "error");
            yield frame(`Forced edges already form a cycle at ${a}-${b}, so no solution exists.`, 1);
            break;
        }
        yield frame(`Forced edge ${a}-${b} joins two different components.`, 1);
    }
    if (!forcedOk) {
        feasible = false;
        yield frame("Done: the constraints are infeasible.", 7);
        return;
    }
    yield frame(`All ${forced.length} forced edge(s) form a forest.`, 1);

    const comp = makeDsu();
    for (const [a, b] of forced) comp.union(a, b);
    for (const node of nodes) {
        const label = node.id.replace("node-", "");
        const root = comp.find(label);
        node.label = `${label}@${root}`;
        node.metadata = { ...node.metadata, component: root };
        nodeState.set(node.id, "sorted");
    }
    yield frame(`Contract the forced edges; components are ${vertices.map((v) => `${v}→${comp.find(v)}`).join(", ")}.`, 2);

    for (let index = 0; index < edgeList.length; index += 1) {
        const [a, b] = edgeList[index] ?? [];
        if (!a || !b) continue;
        if (forbiddenKeys.has(keyOf(a, b))) {
            edgeState.set(index, "error");
        }
    }
    const both = [...forcedKeys].filter((key) => forbiddenKeys.has(key));
    if (both.length > 0) {
        feasible = false;
        yield frame(`Edge ${both[0]} is both forced and forbidden, so no solution exists.`, 3);
        yield frame("Done: the constraints are infeasible.", 7);
        return;
    }
    yield frame("Forbidden edges are deleted; forced edges stay in the tree.", 3);

    const order = edgeList
        .map((_, index) => index)
        .filter((index) => {
            const [a, b] = edgeList[index] ?? [];
            if (!a || !b) return false;
            const key = keyOf(a, b);
            return !forcedKeys.has(key) && !forbiddenKeys.has(key);
        })
        .sort((x, y) => (edgeList[x]?.[2] ?? 0) - (edgeList[y]?.[2] ?? 0) || x - y);
    yield frame(`Sort the remaining ${order.length} edge(s) by weight.`, 4);

    accepted = [...forcedIndices];
    weight = forcedIndices.reduce((sum, i) => sum + (edgeList[i]?.[2] ?? 0), 0);
    const roots = new Set(vertices.map((v) => comp.find(v)));
    const needed = roots.size - 1;
    let added = 0;

    for (const index of order) {
        if (added >= needed) break;
        const [a, b, w] = edgeList[index] ?? [];
        if (!a || !b) continue;
        edgeState.set(index, "comparing");
        nodeState.set(`node-${a}`, "comparing");
        nodeState.set(`node-${b}`, "comparing");
        yield frame(`Consider ${a}-${b} (weight ${w}).`, 5);
        if (comp.union(a, b)) {
            accepted.push(index);
            added += 1;
            weight += w ?? 0;
            edgeState.set(index, "sorted");
            yield frame(`Add ${a}-${b}; it joins two components.`, 5);
        } else {
            edgeState.set(index, "swapped");
            yield frame(`Skip ${a}-${b}; its endpoints are already connected.`, 5);
        }
    }

    feasible = added >= needed;
    if (feasible) {
        yield frame(`One component now spans every vertex after ${added} added edge(s).`, 6);
    }
    yield frame(
        feasible
            ? `Done: constrained MST weight ${weight} with edges ${accepted.map((i) => `${edgeList[i]?.[0]}-${edgeList[i]?.[1]}(${edgeList[i]?.[2]})`).join(", ")}.`
            : "Done: no spanning tree satisfies the constraints.",
        7,
    );
}

const module: AlgorithmModule = {
    id: "constrained-mst",
    name: "Constrained MST",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        forced: DEFAULT_FORCED,
        forbidden: DEFAULT_FORBIDDEN,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the weighted graph with forced and forbidden edges",
        "check that the forced edges contain no cycle",
        "contract every forced edge into one component",
        "remove forbidden edges that are not forced",
        "sort the remaining edges by weight",
        "add an edge when its endpoints lie in different components",
        "stop when one component spans all vertices",
        "done: report the constrained minimum weight or infeasible",
    ],
    education: {
        intuition:
            "Forcing an edge means every solution contains it, so the two endpoints can be glued together; forbidding an edge means it can never be used, so it can be deleted. After those two reductions the problem is an ordinary minimum spanning tree on a smaller graph, and Kruskal finishes it. The only extra work is detecting contradictions before the reduction.",
        invariants: [
            "The forced edges stay acyclic, so contraction is well defined.",
            "Forbidden edges never enter the contracted graph.",
            "Kruskal's accepted edges plus the forced edges form a spanning tree of the contracted graph.",
        ],
        correctness:
            "Contracting a forced edge identifies its endpoints without changing which edge sets form spanning trees, and deleting a forbidden edge removes exactly the solutions that use it. Kruskal is correct on the resulting graph by the cut property, so the combined tree is minimum among all trees containing every forced edge and no forbidden one. If contraction leaves the graph disconnected, no feasible tree exists.",
        complexityRationale:
            "The forced-edge checks and contraction are near-linear with union-find, and sorting the remaining edges dominates at O(E log E). Union-find, the edge list, and the visual entities use O(V + E) space.",
        uses: [
            "Network design with must-have and banned links",
            "Warm-starting spanning-tree optimization from a partial solution",
            "Sensitivity analysis of a minimum spanning tree",
        ],
        references: [
            "J. B. Kruskal, On the Shortest Spanning Subtree of a Graph, 1956",
            "R. L. Graham and P. Hell, On the History of the Minimum Spanning Tree Problem, 1985",
        ],
        workedExample:
            "With A-B forced and C-D forbidden, contract A and B and delete C-D. Kruskal then takes B-C (2), D-E (4), and B-D (6), skipping A-C (5) because A and C are already connected. The total is 1 + 2 + 4 + 6 = 13.",
    },
};

export default module;
