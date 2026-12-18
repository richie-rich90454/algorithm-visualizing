/**
 * boundary-traversal.ts - Boundary Traversal of a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The boundary of a binary tree is the outline you would trace around it:
 * the left boundary from the root down, then every leaf from left to right,
 * then the right boundary from the bottom up. A node that is a leaf belongs
 * only to the leaf part, so it is never repeated. The root is emitted once,
 * at the start of the left boundary.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each node is examined a constant number of times
 *   Space: O(n) for the recursion-free walks and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being added is YELLOW (comparing).
 *   - Completed boundary nodes are GREEN (sorted).
 *   - Nodes outside the boundary stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The three parts are disjoint once leaves are excluded from the sides.
 *   - For a path-shaped tree the result is just the path's nodes.
 *   - For a single node the result is that node.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id?: string;
    left?: string | null;
    right?: string | null;
}

interface BoundaryInput {
    root?: string;
    nodes?: TreeNodeSpec[];
}

const DEFAULT_NODES: TreeNodeSpec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: "G" },
    { id: "D", left: "H", right: "I" },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
    { id: "G", left: "J", right: "K" },
    { id: "H", left: null, right: null },
    { id: "I", left: null, right: null },
    { id: "J", left: null, right: null },
    { id: "K", left: null, right: null },
];
const DEFAULT_ROOT = "A";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BoundaryInput | null) ?? {};
    const rawNodes =
        Array.isArray(task.nodes) && task.nodes.length > 0 ? task.nodes : DEFAULT_NODES;
    const nodes: Array<{ id: string; left: string | null; right: string | null }> = [];
    const seen = new Set<string>();
    for (const raw of rawNodes) {
        const id = typeof raw?.id === "string" && raw.id.length > 0 ? raw.id : null;
        if (id === null || seen.has(id)) {
            continue;
        }
        seen.add(id);
        nodes.push({
            id,
            left: typeof raw.left === "string" && raw.left.length > 0 ? raw.left : null,
            right: typeof raw.right === "string" && raw.right.length > 0 ? raw.right : null,
        });
    }
    const ids = nodes.map((n) => n.id);
    const idSet = new Set(ids);
    const leftOf = new Map<string, string | null>();
    const rightOf = new Map<string, string | null>();
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        parentMap.set(id, null);
    }
    for (const node of nodes) {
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

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: 0,
        entities: baseNodes.map((n) => ({
            ...n,
            state: stateOf.get(n.label) ?? "unvisited",
            metadata: { ...n.metadata },
        })),
        edges: baseEdges.map((e) => ({ ...e }) as VisualEdge),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame = snapshot(description, codeLineNumber, meta);
        frame.stepNumber = step;
        step += 1;
        return frame;
    };

    const isLeaf = (id: string): boolean =>
        (leftOf.get(id) ?? null) === null && (rightOf.get(id) ?? null) === null;

    yield emit(`Read the binary tree rooted at ${root}.`, 0, { root });

    const leftBoundary: string[] = [];
    // Guards against cyclic or shared child links so every walk always terminates.
    const leftSeen = new Set<string>();
    let cursor: string | null = root;
    while (cursor !== null && !leftSeen.has(cursor)) {
        leftSeen.add(cursor);
        if (!isLeaf(cursor)) {
            leftBoundary.push(cursor);
            stateOf.set(cursor, "comparing");
            yield emit(`Left boundary includes ${cursor}.`, 1, { side: "left", node: cursor });
            stateOf.set(cursor, "sorted");
        }
        cursor = leftOf.get(cursor) ?? rightOf.get(cursor) ?? null;
    }
    yield emit(`Left boundary is ${leftBoundary.join(", ")}.`, 1, { left: [...leftBoundary] });

    const leaves: string[] = [];
    const leafStack: string[] = root === undefined ? [] : [root];
    const leafSeen = new Set<string>();
    while (leafStack.length > 0) {
        const id = leafStack.pop();
        if (id === undefined || leafSeen.has(id)) {
            continue;
        }
        leafSeen.add(id);
        const right = rightOf.get(id) ?? null;
        const left = leftOf.get(id) ?? null;
        if (right !== null) {
            leafStack.push(right);
        }
        if (left !== null) {
            leafStack.push(left);
        }
        if (isLeaf(id)) {
            leaves.push(id);
            stateOf.set(id, "comparing");
            yield emit(`Leaf ${id} joins the boundary.`, 2, { leaf: id, count: leaves.length });
            stateOf.set(id, "sorted");
        }
    }
    yield emit(`Leaves are ${leaves.join(", ")}.`, 2, { leaves: [...leaves] });

    const rightBoundary: string[] = [];
    const rightSeen = new Set<string>();
    cursor = root;
    while (cursor !== null && !rightSeen.has(cursor)) {
        rightSeen.add(cursor);
        if (!isLeaf(cursor)) {
            rightBoundary.push(cursor);
            stateOf.set(cursor, "comparing");
            yield emit(`Right boundary collects ${cursor} for reversal.`, 3, {
                side: "right",
                node: cursor,
            });
            stateOf.set(cursor, "sorted");
        }
        cursor = rightOf.get(cursor) ?? leftOf.get(cursor) ?? null;
    }
    rightBoundary.reverse();
    yield emit(
        `Right boundary bottom up is ${rightBoundary.filter((id) => id !== root).join(", ")}.`,
        3,
        {
            right: rightBoundary.filter((id) => id !== root),
        },
    );

    const order: string[] = [];
    for (const id of [...leftBoundary, ...leaves, ...rightBoundary]) {
        if (id !== root && order.includes(id)) {
            continue;
        }
        if (!order.includes(id)) {
            order.push(id);
        }
    }
    yield emit("Join the three parts, keeping the root only once.", 4, { order: [...order] });

    for (const id of order) {
        stateOf.set(id, "sorted");
    }
    yield emit(`Boundary order is ${order.join(", ")}.`, 5, { order: [...order] });
}

const module: AlgorithmModule = {
    id: "boundary-traversal",
    name: "Boundary Traversal",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and start at the root",
        "walk the left boundary top down, skipping leaves",
        "collect every leaf from left to right",
        "walk the right boundary bottom up, skipping leaves",
        "join the three parts without repeating the root",
        "return the boundary order",
    ],
    education: {
        intuition:
            "Stand outside the tree and trace its silhouette. You go down the left side, across the bottom through every leaf, and back up the right side. Leaves are the bottom edge, so the side walks stop before them and the leaf walk owns them.",
        invariants: [
            "The left and right walks only emit non-leaf nodes.",
            "The leaf walk emits every leaf exactly once, in inorder.",
            "The root appears once, at the front of the left part.",
        ],
        correctness:
            "The left walk follows the outermost left edge by preferring a left child and falling back to a right child, so it visits exactly the non-leaf nodes on the silhouette's left side. The inorder leaf walk visits leaves in their left-to-right order, which is the bottom edge. The right walk does the mirror image and is reversed to run bottom up. The three sets are disjoint apart from the root, which the join keeps once, so the concatenation is exactly the outline.",
        complexityRationale:
            "Each of the three walks follows one root-to-leaf path or visits each leaf once, and leaves are visited by the inorder walk exactly once. Every node is therefore touched O(1) times, for O(n) time. The output and the node maps hold O(n) entries.",
        uses: [
            "Drawing the outline of hierarchical diagrams",
            "Computing a compact perimeter description of a tree",
            "Teaching the separation between structural walks and data walks",
        ],
        references: [
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, Chapter 2 (tree traversal)",
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.3 (binary trees)",
        ],
        workedExample:
            "For a root A with children B and C, B with children D and E, C with leaves F and G, and D with leaves H and I, the left boundary is A, B, D, the leaves are H, I, E, F, G, and the right boundary bottom up is C. The boundary order is A, B, D, H, I, E, F, G, C.",
    },
};

export default module;
