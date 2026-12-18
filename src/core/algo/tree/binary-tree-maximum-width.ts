/**
 * binary-tree-maximum-width.ts - Maximum Width of a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The width of one level is the distance between its leftmost and rightmost
 * occupied slots, plus one. Missing nodes still occupy slots, so a level with
 * two nodes far apart can be wider than a crowded level. Giving the root
 * position 0 and the children of position p positions 2p and 2p + 1 makes the
 * slot of every node computable, and a level-order sweep visits each level
 * contiguously.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each node enters and leaves the queue once
 *   Space: O(n) for the queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current level is YELLOW (comparing).
 *   - Finished levels are GREEN (sorted).
 *   - The widest level so far is reported in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Width counts slots, not nodes.
 *   - A complete tree of height h has width 2^h at its last level.
 *   - A path has width 1 at every level.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeNodeSpec {
    id?: string;
    left?: string | null;
    right?: string | null;
}

interface WidthInput {
    root?: string;
    nodes?: TreeNodeSpec[];
}

const DEFAULT_NODES: TreeNodeSpec[] = [
    { id: "A", left: "B", right: "C" },
    { id: "B", left: "D", right: null },
    { id: "C", left: null, right: "G" },
    { id: "D", left: "H", right: null },
    { id: "G", left: null, right: null },
    { id: "H", left: null, right: null },
];
const DEFAULT_ROOT = "A";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WidthInput | null) ?? {};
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

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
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
        };
        step += 1;
        return frame;
    };

    yield emit(`Read the binary tree and place ${root} at position 0.`, 0, { root });

    const queue: Array<{ id: string; position: number }> = [{ id: root, position: 0 }];
    // Guard against cyclic or shared child links so the sweep always terminates.
    const reached = new Set<string>([root]);
    let maxWidth = 0;
    let levelNumber = 0;

    while (queue.length > 0) {
        const levelSize = queue.length;
        const level: Array<{ id: string; position: number }> = [];
        for (let k = 0; k < levelSize; k += 1) {
            const item = queue.shift();
            if (item === undefined) {
                continue;
            }
            level.push({ id: item.id, position: item.position });
            stateOf.set(item.id, "comparing");
        }

        const first = level[0]?.position ?? 0;
        const last = level[level.length - 1]?.position ?? 0;
        yield emit(
            `Level ${levelNumber}: occupy positions ${level.map((n) => `${n.id}@${n.position}`).join(", ")}.`,
            1,
            {
                level: levelNumber,
                first,
                last,
                nodes: level.map((n) => n.id),
            },
        );

        const enqueued: Array<{ id: string; position: number }> = [];
        for (const item of level) {
            const left = leftOf.get(item.id) ?? null;
            const right = rightOf.get(item.id) ?? null;
            if (left !== null && !reached.has(left)) {
                reached.add(left);
                queue.push({ id: left, position: 2 * item.position + 1 });
                enqueued.push({ id: left, position: 2 * item.position + 1 });
            }
            if (right !== null && !reached.has(right)) {
                reached.add(right);
                queue.push({ id: right, position: 2 * item.position + 2 });
                enqueued.push({ id: right, position: 2 * item.position + 2 });
            }
        }
        if (enqueued.length > 0) {
            yield emit(`Enqueue ${enqueued.map((n) => `${n.id}@${n.position}`).join(", ")}.`, 2, {
                enqueued: enqueued.map((n) => n.id),
            });
        }

        const width = last - first + 1;
        yield emit(`Width of this level is ${last} - ${first} + 1 = ${width}.`, 3, {
            first,
            last,
            width,
        });

        if (width > maxWidth) {
            maxWidth = width;
        }
        yield emit(`Maximum width so far is ${maxWidth}.`, 4, { maxWidth });

        for (const item of level) {
            stateOf.set(item.id, "sorted");
        }
        levelNumber += 1;
    }

    yield emit(`The maximum width is ${maxWidth}.`, 5, { maxWidth });
}

const module: AlgorithmModule = {
    id: "binary-tree-maximum-width",
    name: "Binary Tree Maximum Width",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT, nodes: DEFAULT_NODES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree and place the root at position 0",
        "for each level, record the first and last occupied position",
        "enqueue left child at 2p and right child at 2p + 1",
        "compute the level width as last minus first plus one",
        "keep the largest width seen",
        "return the maximum width",
    ],
    education: {
        intuition:
            "Lay the tree out on an imaginary grid where the root is at 0 and each child doubles the index and adds 0 or 1. Two nodes on the same level may be separated by many empty slots, and the width of that level is the span from the first to the last occupied slot. Sweep levels with a queue and keep the largest span.",
        invariants: [
            "A node at position p has children at 2p + 1 and 2p + 2.",
            "The queue holds exactly the nodes of the next level, in left-to-right order.",
            "The recorded maximum is the largest level span seen so far.",
        ],
        correctness:
            "The position rule is applied uniformly from the root, so two nodes share a level exactly when they have the same depth, and their positions reflect every left/right branch on the path. Because the queue processes a level completely before its children, the first and last items of each batch are the leftmost and rightmost occupied slots, and their difference plus one is the level width by definition. Taking the maximum over all levels gives the tree's maximum width.",
        complexityRationale:
            "Every node is enqueued once and dequeued once, and the constant work per node covers its position arithmetic and state update, so the sweep is O(n). The queue holds at most one level, which is O(n) in the worst case.",
        uses: [
            "Sizing level-by-level renderings of trees",
            "Detecting sparse levels in heap-shaped arrays",
            "Teaching the difference between node count and occupied span",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 22 (breadth-first search)",
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, Chapter 2",
        ],
        workedExample:
            "For A with children B and C, B with left child D, C with right child G, and D with left child H: level 0 has A at 0 (width 1), level 1 has B at 1 and C at 2 (width 2), level 2 has D at 3 and G at 6 (width 4), and level 3 has H at 7 (width 1). The maximum width is 4.",
    },
};

export default module;
