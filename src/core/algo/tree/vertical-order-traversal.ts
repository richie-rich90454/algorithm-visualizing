/**
 * vertical-order-traversal.ts - Vertical Order Traversal of a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary tree is swept level by level while every node carries a horizontal
 * distance: the root sits in column 0, a left child moves one column left, and
 * a right child moves one column right. Nodes are then read column by column
 * from left to right. Inside one column the reading order is top to bottom,
 * and nodes on the same level keep the order in which the sweep met them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - the sweep is linear, the column sort dominates
 *   Space: O(n) for the queue, the column table, and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being dequeued is YELLOW (comparing).
 *   - Children just enqueued are ORANGE (active).
 *   - A finished column is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Two nodes share a column exactly when their horizontal distances match.
 *   - The leftmost and rightmost columns are the tree's horizontal extent.
 *   - A binary search tree read this way is not sorted; column order is
 *     geometric, not key order.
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

interface VerticalInput {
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
    const task = (input as VerticalInput | null) ?? {};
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
    if (nodes.length === 0) {
        nodes.push(
            ...DEFAULT_NODES.map((n) => ({
                id: n.id as string,
                left: n.left ?? null,
                right: n.right ?? null,
            })),
        );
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

    const baseNodes = makeTreeNodes(parentMap, ids);
    const baseEdges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(baseNodes.map((n) => [n.id, n]));

    const columnOf = new Map<string, number>();
    const levelOf = new Map<string, number>();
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
            metadata: {
                ...n.metadata,
                column: columnOf.get(n.label) ?? 0,
                level: levelOf.get(n.label) ?? 0,
            },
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

    yield emit("Read the binary tree and start at the root with column 0.", 0, {
        root,
        nodes: ids.length,
    });

    const queue: Array<{ id: string; column: number; level: number }> = [];
    const order: string[] = [];
    const visited: string[] = [];
    const processed = new Set<string>();
    queue.push({ id: root, column: 0, level: 0 });
    columnOf.set(root, 0);
    levelOf.set(root, 0);
    stateOf.set(root, "active");
    yield emit(`Enqueue ${root} at column 0.`, 1, { queue: [root] });

    while (queue.length > 0) {
        const current = queue.shift();
        if (!current || processed.has(current.id)) {
            continue;
        }
        processed.add(current.id);
        columnOf.set(current.id, current.column);
        levelOf.set(current.id, current.level);
        visited.push(current.id);
        order.push(current.id);
        stateOf.set(current.id, current.id === root ? "sorted" : "visited");
        yield emit(
            `Dequeue ${current.id} and record column ${current.column} at level ${current.level}.`,
            2,
            { current: current.id, column: current.column, recorded: [...order] },
        );

        const children: Array<{ id: string; column: number }> = [];
        const left = leftOf.get(current.id) ?? null;
        const right = rightOf.get(current.id) ?? null;
        if (left !== null) {
            children.push({ id: left, column: current.column - 1 });
        }
        if (right !== null) {
            children.push({ id: right, column: current.column + 1 });
        }
        for (const child of children) {
            if (processed.has(child.id)) {
                continue;
            }
            columnOf.set(child.id, child.column);
            levelOf.set(child.id, current.level + 1);
            stateOf.set(child.id, "active");
            queue.push({ id: child.id, column: child.column, level: current.level + 1 });
        }
        if (children.length > 0) {
            yield emit(`Enqueue ${children.map((c) => `${c.id} at ${c.column}`).join(", ")}.`, 3, {
                queue: queue.map((q) => q.id),
            });
        }
    }

    yield emit("The queue is empty; every node has a column and a level.", 4, {
        columns: ids.length > 0 ? [...new Set(ids.map((id) => columnOf.get(id) ?? 0))].length : 0,
    });

    const sorted = [...ids].sort((a, b) => {
        const ca = columnOf.get(a) ?? 0;
        const cb = columnOf.get(b) ?? 0;
        if (ca !== cb) {
            return ca - cb;
        }
        const la = levelOf.get(a) ?? 0;
        const lb = levelOf.get(b) ?? 0;
        if (la !== lb) {
            return la - lb;
        }
        return visited.indexOf(a) - visited.indexOf(b);
    });

    const columns = new Map<number, string[]>();
    for (const id of sorted) {
        const column = columnOf.get(id) ?? 0;
        const bucket = columns.get(column) ?? [];
        bucket.push(id);
        columns.set(column, bucket);
    }
    const columnKeys = [...columns.keys()].sort((a, b) => a - b);

    for (const key of columnKeys) {
        for (const id of columns.get(key) ?? []) {
            stateOf.set(id, "sorted");
        }
        yield emit(`Column ${key} reads ${(columns.get(key) ?? []).join(", ")}.`, 5, {
            column: key,
            entries: [...(columns.get(key) ?? [])],
        });
    }

    yield emit(`Vertical order is ${sorted.join(", ")}.`, 6, {
        order: [...sorted],
        columns: columnKeys.length,
    });
}

const module: AlgorithmModule = {
    id: "vertical-order-traversal",
    name: "Vertical Order Traversal",
    category: "tree",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and start at the root with column 0",
        "enqueue the root with horizontal distance 0",
        "dequeue a node and record its column and level",
        "enqueue left child at column minus 1 and right child at column plus 1",
        "repeat until the queue is empty",
        "sort nodes by column, then level, then sweep order",
        "return the columns as the vertical order",
    ],
    education: {
        intuition:
            "Imagine dropping the tree onto a numbered set of vertical lines. The root sits on line 0, every left edge shifts one line left, and every right edge shifts one line right. Reading the lines from left to right, and each line from top to bottom, gives the vertical order.",
        invariants: [
            "A node's column equals its horizontal distance from the root.",
            "A node's level equals its depth in the tree.",
            "Inside one column, nodes are ordered by level and then by the order the sweep met them.",
        ],
        correctness:
            "The sweep assigns every node exactly one horizontal distance and one level, because each node is reached from its unique parent and inherits the parent's column shifted by the edge direction. Sorting all nodes by column, then level, then sweep order therefore groups exactly the nodes that share a vertical line and orders each group top to bottom. Ties on the same level are broken by sweep order, which is the order in which the breadth-first search discovered them, so the result is well defined and deterministic.",
        complexityRationale:
            "The breadth-first sweep visits every node and edge once, which costs O(n). Sorting the n nodes by column and level costs O(n log n) in the worst case. The queue, the column table, and the emitted frames each hold O(n) entries.",
        uses: [
            "Drawing trees with non-overlapping vertical lanes",
            "Column-wise layout of syntax and parse trees",
            "Teaching the difference between geometric order and traversal order",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 22 (breadth-first search)",
            "Knuth, The Art of Computer Programming, Volume 1, Section 2.3 (binary tree traversal)",
        ],
        workedExample:
            "For a root A with left child B and right child C, B with children D and E, and C with children F and G, the columns are -2: D, -1: B, 0: A then E then F, 1: C, 2: G. The vertical order is D, B, A, E, F, C, G.",
    },
};

export default module;
