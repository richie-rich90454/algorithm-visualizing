/**
 * tree-maximum-cut.ts - Maximum Cut on a Tree by Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cut splits the vertices into two sides; its size is the number of edges
 * with endpoints on different sides. On a tree the problem is easy: root the
 * tree and keep two values per vertex, the best cut inside its subtree when
 * the vertex sits on side 0 and when it sits on side 1. Each child contributes
 * either its same-side value (no cut edge) or its opposite-side value plus one
 * (the parent-child edge is cut), so the parent simply takes the better of the
 * two for each of its own sides.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every edge is combined exactly once
 *   Space: O(n) for the two tables and the children lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Finished subtrees are BLUE (visited).
 *   - Edges chosen for the cut are GREEN (path).
 *   - The reconstructed optimal sides are CYAN (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The two states are enough because a subtree only talks to its parent
 *     through one edge.
 *   - On a path the optimum alternates sides and cuts every edge.
 *   - On a star the optimum puts the center on one side and every leaf on the
 *     other, cutting every edge.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id?: string;
    left?: string | null;
    right?: string | null;
}

interface MaxCutInput {
    root?: string;
    nodes?: TreeNodeSpec[];
}

const DEFAULT_NODES: TreeNodeSpec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: null },
    { id: "D", left: null, right: null },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
];
const DEFAULT_ROOT = "A";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MaxCutInput | null) ?? {};
    const rawNodes =
        Array.isArray(task.nodes) && task.nodes.length > 0 ? task.nodes : DEFAULT_NODES;
    const nodes: Array<{ id: string; left: string | null; right: string | null }> = [];
    const seen = new Set<string>();
    for (const raw of rawNodes) {
        const id = typeof raw?.id === "string" && raw.id.length > 0 ? raw.id : null;
        if (id === null || seen.has(id)) continue;
        seen.add(id);
        nodes.push({
            id,
            left: typeof raw.left === "string" && raw.left.length > 0 ? raw.left : null,
            right: typeof raw.right === "string" && raw.right.length > 0 ? raw.right : null,
        });
    }
    const ids = nodes.map((node) => node.id);
    const idSet = new Set(ids);
    const parentMap = new Map<string, string | null>();
    const children = new Map<string, string[]>();
    for (const id of ids) {
        parentMap.set(id, null);
        children.set(id, []);
    }
    for (const node of nodes) {
        for (const child of [node.left, node.right]) {
            if (child !== null && idSet.has(child) && parentMap.get(child) === null) {
                parentMap.set(child, node.id);
            }
        }
    }
    breakParentCycles(parentMap);
    for (const [child, parent] of parentMap) {
        if (parent !== null) children.get(parent)?.push(child);
    }
    const requestedRoot = typeof task.root === "string" ? task.root : DEFAULT_ROOT;
    const root = idSet.has(requestedRoot)
        ? requestedRoot
        : (ids.find((id) => parentMap.get(id) === null) ?? ids[0]);
    if (root === undefined) {
        return;
    }

    const baseNodes = makeTreeNodes(parentMap, ids);
    const baseEdges = makeTreeEdges(parentMap, ids);
    const nodeState = new Map<string, EntityState>();
    const edgeState = new Map<string, EntityState>();
    for (const id of ids) nodeState.set(id, "unvisited");
    for (const edge of baseEdges) edgeState.set(edge.id, "idle");

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: baseNodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: baseEdges.map((edge) => ({
            ...edge,
            state: edgeState.get(edge.id) ?? "idle",
        })) as VisualEdge[],
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    yield emit(`Read the tree and root it at ${root}.`, 0, { root, nodes: ids.length });

    const order: string[] = [];
    const stack: string[] = [root];
    while (stack.length > 0) {
        const id = stack.pop() as string;
        order.push(id);
        const kids = children.get(id) ?? [];
        for (let index = kids.length - 1; index >= 0; index -= 1) {
            stack.push(kids[index] as string);
        }
    }
    const postOrder = [...order].reverse();
    yield emit(`Post-order is ${postOrder.join(", ")}; leaves come first.`, 1, {
        postOrder: postOrder.join(","),
    });

    const dp0 = new Map<string, number>();
    const dp1 = new Map<string, number>();
    for (const id of ids) {
        dp0.set(id, 0);
        dp1.set(id, 0);
    }
    for (const id of postOrder) {
        nodeState.set(id, "comparing");
        for (const child of children.get(id) ?? []) {
            const edgeId = `edge-${id}-${child}`;
            const child0 = dp0.get(child) ?? 0;
            const child1 = dp1.get(child) ?? 0;
            const keep0 = Math.max(child0, child1 + 1);
            const keep1 = Math.max(child1, child0 + 1);
            dp0.set(id, (dp0.get(id) ?? 0) + keep0);
            dp1.set(id, (dp1.get(id) ?? 0) + keep1);
            yield emit(
                `Combine child ${child} into ${id}: side 0 gains ${keep0}, side 1 gains ${keep1}.`,
                2,
                { parent: id, child, keep0, keep1 },
            );
            yield emit(
                `Side 0 of ${id} prefers ${child} on side ${child1 + 1 >= child0 ? 1 : 0}.`,
                3,
                { parent: id, child, best: keep0 },
            );
            yield emit(
                `Side 1 of ${id} prefers ${child} on side ${child0 + 1 >= child1 ? 0 : 1}.`,
                4,
                { parent: id, child, best: keep1 },
            );
            edgeState.set(edgeId, "visited");
        }
        nodeState.set(id, "visited");
    }

    const best = Math.max(dp0.get(root) ?? 0, dp1.get(root) ?? 0);
    const side = new Map<string, number>();
    side.set(root, (dp1.get(root) ?? 0) > (dp0.get(root) ?? 0) ? 1 : 0);
    yield emit(`The best root value is ${best}; trace one optimal side assignment.`, 5, {
        best,
        dp0: dp0.get(root) ?? 0,
        dp1: dp1.get(root) ?? 0,
    });

    const trace: string[] = [root];
    while (trace.length > 0) {
        const id = trace.pop() as string;
        const own = side.get(id) ?? 0;
        nodeState.set(id, "highlight");
        for (const child of children.get(id) ?? []) {
            const child0 = dp0.get(child) ?? 0;
            const child1 = dp1.get(child) ?? 0;
            const pickOpposite = own === 0 ? child1 + 1 >= child0 : child0 + 1 >= child1;
            const childSide = pickOpposite ? 1 - own : own;
            side.set(child, childSide);
            if (childSide !== own) {
                edgeState.set(`edge-${id}-${child}`, "path");
            }
            trace.push(child);
        }
    }
    yield emit(
        `Optimal cut edges: ${
            baseEdges
                .filter((edge) => edgeState.get(edge.id) === "path")
                .map((edge) => edge.id)
                .join(", ") || "none"
        }.`,
        6,
        {
            maximumCut: Math.max(dp0.get(root) ?? 0, dp1.get(root) ?? 0),
            sides: ids.map((id) => `${id}:${side.get(id) ?? 0}`).join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "tree-maximum-cut",
    name: "Tree Maximum Cut",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the tree and root it",
        "walk the tree in post-order so children finish first",
        "for each child, combine its two states into the parent",
        "dp[parent][0] takes the better of child side 0 or child side 1 plus the cut",
        "dp[parent][1] takes the better of child side 1 or child side 0 plus the cut",
        "choose the better root state and trace the sides back down",
        "return the maximum cut size",
    ],
    education: {
        intuition:
            "A cut only cares which side each vertex is on, and in a tree the part below a vertex is connected to the rest through a single edge. That makes the subtree independent once the vertex's side is fixed, which is exactly what a two-state DP captures.",
        invariants: [
            "dp0[u] is the largest cut inside u's subtree when u is on side 0.",
            "dp1[u] is the largest cut inside u's subtree when u is on side 1.",
            "Every child is combined exactly once, after its own subtree is finished.",
        ],
        correctness:
            "Take any optimal cut of the subtree rooted at u with u on side 0. For each child v, the edge u-v is either uncut, which leaves v on side 0 and contributes dp0[v], or cut, which puts v on side 1 and contributes dp1[v] + 1. The choices for different children are independent, so taking the maximum per child is optimal, and the recurrence considers every possibility. Induction on subtree height proves both states correct, and the answer is the better of the two root states.",
        complexityRationale:
            "The post-order visits each vertex once, and each edge is examined once when its parent combines the child. Each examination does constant work, so the total is O(n). Two number tables and the children lists use O(n) space.",
        uses: [
            "Partitioning VLSI netlists and circuit layers to minimize cross-layer wires",
            "Ground-state searches in Ising spin models on tree-like lattices",
            "Balancing two-way splits in hierarchical clustering and community detection",
        ],
        references: [
            "Korte and Vygen, Combinatorial Optimization: Theory and Algorithms, Chapter 2",
            "Garey and Johnson, Computers and Intractability, problem ND16 (maximum cut)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6 (dynamic programming on trees)",
        ],
        workedExample:
            "For the default tree, leaves D, E, F start at (0, 0). At B, child D gives side 0 the value max(0, 1) = 1 and side 1 the value 1 as well; E doubles both to 2. At C, F gives (1, 1). At A, B contributes max(2, 3) = 3 to side 0 and 3 to side 1, while C contributes 2 to each. So side 0 reaches 5 and side 1 reaches 5, and the maximum cut has 5 edges - every edge can be cut because the tree is bipartite.",
    },
};

export default module;
