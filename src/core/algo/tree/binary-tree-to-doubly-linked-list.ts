/**
 * binary-tree-to-doubly-linked-list.ts - Flatten a Binary Tree into a List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An inorder walk of a binary tree visits nodes in a fixed order. This module
 * rewires the walk into a circular doubly linked list: each visited node points
 * back to the previous one and forward to the next, and the last node points
 * to the first. The original tree shape is kept for layout, while the list
 * links are drawn on top of it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each node is pushed, popped, and linked once
 *   Space: O(h) for the stack plus O(n) for the link maps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node on the stack is YELLOW (comparing).
 *   - A node already linked into the list is GREEN (sorted).
 *   - List links are CYAN (path); original tree edges stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The list order is exactly the inorder sequence.
 *   - The list is circular, so every node has one successor and one predecessor.
 *   - The head is the leftmost node of the tree.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id?: string;
    left?: string | null;
    right?: string | null;
}

interface ListInput {
    root?: string;
    nodes?: TreeNodeSpec[];
}

const DEFAULT_NODES: TreeNodeSpec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: "E" },
    { id: "C", left: "F", right: "G" },
    { id: "D", left: null, right: null },
    { id: "E", left: null, right: null },
    { id: "F", left: null, right: null },
    { id: "G", left: null, right: null },
];
const DEFAULT_ROOT = "A";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ListInput | null) ?? {};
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
    const nextOf = new Map<string, string>();
    const prevOf = new Map<string, string>();
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, "unvisited");
    }

    const linkedOrder = (start: string | null): string[] => {
        if (start === null) {
            return [];
        }
        const order: string[] = [];
        let current: string | undefined = start;
        while (current !== undefined && !order.includes(current)) {
            order.push(current);
            current = nextOf.get(current);
        }
        return order;
    };

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const listEdges: VisualEdge[] = [...nextOf.entries()].map(([from, to]) => ({
            id: `list-${from}-${to}`,
            sourceId: `node-${from}`,
            targetId: `node-${to}`,
            label: "next",
            state: "path",
            directed: true,
        }));
        return {
            stepNumber: 0,
            entities: baseNodes.map((n) => ({
                ...n,
                state: stateOf.get(n.label) ?? "unvisited",
                metadata: { ...n.metadata },
            })),
            edges: [...baseEdges.map((e) => ({ ...e }) as VisualEdge), ...listEdges],
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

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

    yield emit("Read the binary tree; previous is null and the stack is empty.", 0, { root });

    const stack: string[] = [];
    // Guard against cyclic or shared child links so the inorder walk always terminates.
    const linked = new Set<string>();
    let current: string | null = root;
    let previous: string | null = null;
    let head: string | null = null;

    while (stack.length > 0 || current !== null) {
        while (current !== null) {
            if (stack.includes(current)) break;
            stack.push(current);
            stateOf.set(current, "comparing");
            yield emit(`Push ${current} while descending the left spine.`, 1, {
                stack: [...stack],
                previous: previous ?? "null",
            });
            current = leftOf.get(current) ?? null;
        }

        const node = stack.pop();
        if (node === undefined) {
            continue;
        }
        if (linked.has(node)) {
            current = null;
            continue;
        }
        linked.add(node);
        if (previous !== null) {
            nextOf.set(previous, node);
            prevOf.set(node, previous);
        } else {
            head = node;
        }
        stateOf.set(node, "sorted");
        yield emit(
            previous === null ? `${node} becomes the head.` : `Link ${previous} to ${node}.`,
            2,
            {
                node,
                previous: previous ?? "null",
                list: linkedOrder(head),
            },
        );
        previous = node;

        const right = rightOf.get(node) ?? null;
        if (right !== null) {
            yield emit(`Move to the right child ${right}.`, 3, { node: right });
        }
        current = right;
    }

    const last = previous;
    if (head !== null && last !== null) {
        nextOf.set(last, head);
        prevOf.set(head, last);
        yield emit(`Close the circle: ${last} points back to ${head}.`, 4, {
            head,
            last,
            links: nextOf.size,
        });
    }

    for (const id of ids) {
        stateOf.set(id, "sorted");
    }
    const order = linkedOrder(head);
    yield emit(`Doubly linked list: ${order.join(" <-> ")}.`, 5, {
        list: order,
        head: head ?? "",
    });
}

const module: AlgorithmModule = {
    id: "binary-tree-to-doubly-linked-list",
    name: "Binary Tree to Doubly Linked List",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and set previous to null",
        "descend the left spine, pushing nodes on a stack",
        "pop a node and link it after previous",
        "move to its right child and repeat",
        "join the last node back to the head to close the list",
        "return the head as the leftmost node",
    ],
    education: {
        intuition:
            "The inorder walk already orders the nodes the way a sorted list would. Instead of printing each node, keep a pointer to the node visited just before and make the two point at each other. When the walk ends, connect the last node to the first so the list is circular.",
        invariants: [
            "Every popped node is linked to its predecessor in the list.",
            "The stack holds exactly the ancestors whose left subtrees are unfinished.",
            "Nodes already linked are exactly the inorder prefix visited so far.",
        ],
        correctness:
            "The iterative walk performs the same inorder sequence as the recursive definition: it finishes the left subtree, visits the node, then moves to the right subtree. At each visit the previous node is the immediate predecessor in that sequence, so linking them produces consecutive list neighbors. After the last node the only missing link is from the tail to the head, which closes the circle. Therefore the list order equals the inorder order.",
        complexityRationale:
            "Every node is pushed once, popped once, and linked once, so the work is O(n). The stack holds at most one root-to-leaf path, O(h), and the two link maps and the emitted entities hold O(n) entries.",
        uses: [
            "Turning a binary search tree into a sorted list in place",
            "Implementing iterators over tree-shaped data",
            "Teaching iterative inorder traversal with an explicit stack",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 12 (binary search trees)",
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, Chapter 2",
        ],
        workedExample:
            "For A with left B and right C, B with children D and E, and C with children F and G, the inorder sequence is D, B, E, A, F, C, G. Linking neighbors and closing G back to D gives the circular list D <-> B <-> E <-> A <-> F <-> C <-> G <-> D.",
    },
};

export default module;
