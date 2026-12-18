/**
 * binary-tree-pruning.ts - Prune Subtrees Without a One
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every node carries a zero or a one. A subtree is worth keeping if it holds
 * at least one 1 somewhere. A postorder pass decides this bottom up: a node
 * survives when its own value is 1 or when either pruned child survives.
 * Nodes that do not survive are removed together with their whole subtree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each node is visited once
 *   Space: O(h) for the recursion plus O(n) for the removed set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being examined is YELLOW (comparing).
 *   - A kept node is GREEN (sorted).
 *   - A pruned node turns RED (error) for one frame, then disappears.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The root survives exactly when the tree contains a 1.
 *   - Pruning never creates a new node.
 *   - The survivors still form a connected tree rooted at the original root.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id?: string;
    value?: number;
    left?: string | null;
    right?: string | null;
}

interface PruneInput {
    root?: string;
    nodes?: TreeNodeSpec[];
}

const DEFAULT_NODES: TreeNodeSpec[] = [
    { id: "A", value: 1, left: "B", right: "C" },
    { id: "B", value: 0, left: "D", right: "E" },
    { id: "C", value: 0, left: "F", right: "G" },
    { id: "D", value: 0, left: null, right: null },
    { id: "E", value: 1, left: null, right: null },
    { id: "F", value: 0, left: null, right: null },
    { id: "G", value: 0, left: null, right: null },
];
const DEFAULT_ROOT = "A";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PruneInput | null) ?? {};
    const rawNodes =
        Array.isArray(task.nodes) && task.nodes.length > 0 ? task.nodes : DEFAULT_NODES;
    const nodes: Array<{ id: string; value: number; left: string | null; right: string | null }> =
        [];
    const seen = new Set<string>();
    for (const raw of rawNodes) {
        const id = typeof raw?.id === "string" && raw.id.length > 0 ? raw.id : null;
        if (id === null || seen.has(id)) {
            continue;
        }
        seen.add(id);
        nodes.push({
            id,
            value: Number(raw.value) === 1 ? 1 : 0,
            left: typeof raw.left === "string" && raw.left.length > 0 ? raw.left : null,
            right: typeof raw.right === "string" && raw.right.length > 0 ? raw.right : null,
        });
    }
    const ids = nodes.map((n) => n.id);
    const idSet = new Set(ids);
    const valueOf = new Map<string, number>();
    const leftOf = new Map<string, string | null>();
    const rightOf = new Map<string, string | null>();
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        parentMap.set(id, null);
    }
    for (const node of nodes) {
        valueOf.set(node.id, node.value);
        const left = node.left !== null && idSet.has(node.left) ? node.left : null;
        const right = node.right !== null && idSet.has(node.right) ? node.right : null;
        leftOf.set(node.id, left);
        rightOf.set(node.id, right);
        if (left !== null && !parentMap.get(left)) {
            parentMap.set(left, node.id);
        }
        if (right !== null && !parentMap.get(right)) {
            parentMap.set(right, node.id);
        }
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
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }
    const removed = new Set<string>();

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const visible = baseNodes.filter((n) => !removed.has(n.label));
        const visibleIds = new Set(visible.map((n) => n.id));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: visible.map((n) => ({
                ...n,
                state: stateOf.get(n.label) ?? "unvisited",
                metadata: { ...n.metadata },
            })),
            edges: baseEdges
                .filter((e) => visibleIds.has(e.sourceId) && visibleIds.has(e.targetId))
                .map((e) => ({ ...e }) as VisualEdge),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(`Read the tree; every node carries a zero or a one.`, 0, { root });

    const survivors = new Set<string>();

    // The recursion runs as an explicit stack of frames so each phase can emit
    // its own visualization.
    const work: Array<{ id: string; phase: "enter" | "after-left" | "after-right" }> = [
        { id: root, phase: "enter" },
    ];
    // Guard against cyclic or shared child links so the walk always terminates.
    const expanded = new Set<string>();
    while (work.length > 0) {
        const item = work.pop();
        if (item === undefined) continue;
        const { id, phase } = item;
        if (phase === "enter") {
            if (expanded.has(id)) continue;
            expanded.add(id);
            stateOf.set(id, "comparing");
            const left = leftOf.get(id) ?? null;
            work.push({ id, phase: "after-left" });
            if (left !== null) {
                yield emit(`Prune the left subtree of ${id}.`, 1, { node: id, child: left });
                work.push({ id: left, phase: "enter" });
            }
        } else if (phase === "after-left") {
            const right = rightOf.get(id) ?? null;
            work.push({ id, phase: "after-right" });
            if (right !== null) {
                yield emit(`Prune the right subtree of ${id}.`, 2, { node: id, child: right });
                work.push({ id: right, phase: "enter" });
            }
        } else if (phase === "after-right") {
            const left = leftOf.get(id) ?? null;
            const right = rightOf.get(id) ?? null;
            const keepLeft = left !== null && survivors.has(left);
            const keepRight = right !== null && survivors.has(right);
            if ((valueOf.get(id) ?? 0) === 0 && !keepLeft && !keepRight) {
                stateOf.set(id, "error");
                yield emit(`${id} has value 0 and no surviving child, so remove it.`, 3, {
                    node: id,
                });
                removed.add(id);
            } else {
                survivors.add(id);
                stateOf.set(id, "sorted");
                yield emit(`${id} stays: value ${valueOf.get(id) ?? 0} or a surviving child.`, 4, {
                    node: id,
                });
            }
        }
    }

    const rootKept = survivors.has(root);
    yield emit(
        rootKept
            ? `Pruned tree keeps ${[...survivors].join(", ")}.`
            : "Every node was pruned; the result is empty.",
        5,
        { root: rootKept ? root : "", kept: [...survivors] },
    );
}

const module: AlgorithmModule = {
    id: "binary-tree-pruning",
    name: "Binary Tree Pruning",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree with zero/one values",
        "prune the left subtree",
        "prune the right subtree",
        "if both children are empty and this value is zero, remove this node",
        "otherwise keep this node",
        "return the pruned root",
    ],
    education: {
        intuition:
            "A zero-valued leaf is useless, and so is any node whose whole subtree is zeros. Work from the leaves upward: after both children are cleaned, a node with value zero and no surviving child can go too. Whatever remains is the smallest subtree that still contains every 1.",
        invariants: [
            "A node is marked kept only after both of its children are decided.",
            "Every kept node has a 1 somewhere in its original subtree.",
            "Every removed node has no 1 in its original subtree.",
        ],
        correctness:
            "The postorder stack finishes both children before deciding a node. If the node's value is zero and neither child survived, then by the invariant neither child's subtree contained a 1, and the node itself is zero, so its whole subtree has no 1 and may be removed. Otherwise the node or one child holds a 1, so keeping it preserves that 1. Induction over the postorder shows the survivors are exactly the nodes whose subtree contains a 1, which is the pruned tree.",
        complexityRationale:
            "Each node is pushed and popped a constant number of times by the explicit stack, so the work is O(n). The removed set and survivor set hold O(n) entries, and the stack holds O(h) frames.",
        uses: [
            "Simplifying sparse expression or decision trees",
            "Removing dead branches from parsed syntax trees",
            "Teaching postorder dependency resolution",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 12 (tree walks)",
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, Chapter 2",
        ],
        workedExample:
            "Root A = 1 with left B = 0 (children D = 0 and E = 1) and right C = 0 (children F = 0 and G = 0). D, F, G, and C are removed; B survives because E is 1; A survives. The result is A with children B and E.",
    },
};

export default module;
