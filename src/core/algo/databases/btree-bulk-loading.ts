/**
 * btree-bulk-loading.ts - B+ Tree Bulk Loading
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Building a B+ tree one insert at a time causes repeated splits and wasted
 * space. When the data is already available, bulk loading packs it bottom-up:
 *
 *   1. sort and deduplicate the keys;
 *   2. fill leaf nodes left to right with at most order - 1 keys each;
 *   3. group the children into parents of at most `order` children, where the
 *      parent stores the smallest key of every child after the first;
 *   4. repeat step 3 until a single root remains.
 *
 * Every node ends up at least half full except the root, and the tree is
 * perfectly balanced because all leaves sit at the same level. Searching is
 * the usual B+ tree descent: the parent keys route a probe to exactly one
 * child, and the leaves hold the records.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort plus O(n) to pack the levels
 *   Space: O(n) for the nodes and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per tree node, labeled with its keys.
 *   - The node being filled is YELLOW (comparing).
 *   - Completed nodes are GREEN (sorted); untouched nodes stay GRAY (idle).
 *   - Edges run from each child to its parent (undirected).
 *   - metadata carries the level, the position, the keys, and the parent id.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every key appears exactly once across the leaves, in sorted order.
 *   - Every non-root node has exactly one parent.
 *   - All leaves are on level 0, so the tree is balanced.
 *   - A parent's keys are the first keys of its children after the first.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Node {
    id: string;
    level: number;
    index: number;
    keys: number[];
    parentId: string;
}

const DEFAULT_KEYS = [10, 20, 5, 30, 15, 25, 35, 40, 8, 12, 18, 22];
const DEFAULT_ORDER = 4;

interface Task {
    keys: number[];
    order: number;
}

function normalize(input: unknown): Task {
    const task = (input as { keys?: unknown; order?: unknown } | null) ?? {};
    const keys = Array.isArray(task.keys)
        ? task.keys
              .map(Number)
              .filter((value) => Number.isFinite(value))
              .slice(0, 48)
        : [...DEFAULT_KEYS];
    const order = Number.isFinite(task.order)
        ? Math.max(3, Math.min(6, Math.trunc(Number(task.order))))
        : DEFAULT_ORDER;
    return { keys: keys.length > 0 ? keys : [...DEFAULT_KEYS], order };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { keys, order } = normalize(input);
    const maxKeys = order - 1;
    const levels: Node[][] = [];
    let nodes: Node[] = [];
    let currentId: string | null = null;
    let step = 0;

    const allNodes = (): Node[] => levels.flat();
    const stateOf = (node: Node): EntityState => {
        if (node.id === currentId) return "comparing";
        if (node.parentId.length > 0 || node.level === levels.length - 1) return "sorted";
        return "idle";
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = allNodes().map((node) => ({
            id: node.id,
            type: "node",
            label: node.keys.length > 0 ? node.keys.join("|") : "·",
            value: node.keys[0] ?? -1,
            state: stateOf(node),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                level: node.level,
                index: node.index,
                keys: node.keys.join(","),
                parentId: node.parentId.length > 0 ? node.parentId : "root",
            },
        }));
        const edges: VisualEdge[] = allNodes()
            .filter((node) => node.parentId.length > 0)
            .map((node): VisualEdge => ({
                id: `edge-${node.id}-${node.parentId}`,
                sourceId: node.id,
                targetId: node.parentId,
                label: "",
                state: "idle",
                directed: false,
            }))
            // Only connect nodes that are drawn in this frame.
            .filter((edge) => entities.some((entity) => entity.id === edge.targetId));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                order,
                maxKeys,
                inputKeys: keys.length,
                levels: levels.length,
                counts: levels.map((level) => level.length),
                tree: levels.map((level) => level.map((node) => node.keys.join(","))),
                nodeIds: nodes.map((node) => node.id),
                height: levels.length,
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${keys.length} key(s) and order ${order}, so a node holds at most ${maxKeys} key(s).`,
        0,
    );

    const sorted = [...new Set(keys)].sort((a, b) => a - b);
    yield frame(`Sort and deduplicate to ${sorted.length} key(s): ${sorted.join(", ")}.`, 1, {
        distinct: sorted.length,
    });

    // Spread the keys evenly over the leaves so the last leaf is not nearly empty.
    const leafCount = Math.max(1, Math.ceil(sorted.length / maxKeys));
    const baseSize = Math.floor(sorted.length / leafCount);
    const extraLeaves = sorted.length % leafCount;
    let cursor = 0;
    const leaves: Node[] = [];
    for (let leafIndex = 0; leafIndex < leafCount; leafIndex += 1) {
        const size = baseSize + (leafIndex < extraLeaves ? 1 : 0);
        const chunk = sorted.slice(cursor, cursor + size);
        cursor += size;
        const node: Node = {
            id: `L0-${leaves.length}`,
            level: 0,
            index: leaves.length,
            keys: chunk,
            parentId: "",
        };
        leaves.push(node);
        currentId = node.id;
        yield frame(
            `Pack leaf ${node.index} with keys ${chunk.join("|")} (${chunk.length} of ${maxKeys} slot(s) used).`,
            2,
            {
                leaf: node.index,
                filled: chunk.length,
            },
        );
        const next = sorted[cursor];
        if (next !== undefined) {
            yield frame(
                `Leaf ${node.index} is full, so the next key ${next} starts a new leaf.`,
                3,
                {
                    leaf: node.index,
                    nextKey: next,
                },
            );
        }
    }
    currentId = null;
    levels.push(leaves);
    nodes = leaves;
    yield frame(`Level 0 holds ${leaves.length} leaf node(s) with every key exactly once.`, 4, {
        level: 0,
    });

    while ((levels[levels.length - 1]?.length ?? 0) > 1) {
        const level = levels.length;
        const children = levels[level - 1] as Node[];
        yield frame(`Build level ${level} from ${children.length} child node(s).`, 6, { level });

        const groups: Node[][] = [];
        for (let index = 0; index < children.length; index += order)
            groups.push(children.slice(index, index + order));
        if (groups.length > 1) {
            let last = groups[groups.length - 1] as Node[];
            while (last.length === 1) {
                const previous = groups[groups.length - 2];
                if (!previous || previous.length <= 1) break;
                last.unshift(previous.pop() as Node);
            }
        }

        const parents: Node[] = [];
        for (const group of groups) {
            const parent: Node = {
                id: `L${level}-${parents.length}`,
                level,
                index: parents.length,
                keys: group.slice(1).map((child) => child.keys[0] as number),
                parentId: "",
            };
            parents.push(parent);
            for (const child of group) child.parentId = parent.id;
            currentId = parent.id;
            yield frame(
                `Parent ${parent.index} groups ${group.length} child node(s) and stores separator(s) ${parent.keys.length > 0 ? parent.keys.join("|") : "none"}.`,
                5,
                { level, parent: parent.index, children: group.length },
            );
        }
        currentId = null;
        levels.push(parents);
        nodes = parents;
        yield frame(
            `Level ${level} holds ${parents.length} node(s); ${parents.length === 1 ? "it is the root." : "group again."}`,
            6,
            {
                level,
                count: parents.length,
            },
        );
    }

    const height = levels.length;
    const total = levels.reduce((sum, level) => sum + level.length, 0);
    yield frame(
        `Done: a balanced B+ tree of height ${height} with ${total} node(s) over ${sorted.length} key(s).`,
        7,
        {
            height,
            nodeCount: total,
        },
    );
}

const module: AlgorithmModule = {
    id: "btree-bulk-loading",
    name: "B+ Tree Bulk Loading",
    category: "databases",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { keys: [...DEFAULT_KEYS], order: DEFAULT_ORDER },
    visualType: "tree",
    run,
    pseudocode: [
        "read the keys and the node order (maximum number of children)",
        "sort the keys and remove duplicates",
        "fill leaves left to right with at most order - 1 keys each",
        "when a leaf is full, start the next leaf",
        "all leaves sit on level 0 and cover every key once",
        "group children into parents of at most order children, storing the first key of each child after the first",
        "repeat grouping until a single root remains",
        "done: report the height and the number of nodes",
    ],
    education: {
        intuition:
            "A B+ tree built by insertion spends most of its time splitting half-full nodes and rewriting them. If all the records are already in hand, the same structure can be packed like books on a shelf: fill a leaf, start the next, then summarize each shelf with a small index above it, and summarize those summaries until one root is left. The result is dense, balanced, and much faster to build.",
        invariants: [
            "Every key appears exactly once across the leaves, in increasing order.",
            "Every non-root node has exactly one parent.",
            "Every leaf is on level 0, so all root-to-leaf paths have the same length.",
            "A parent's i-th key is the smallest key of its (i+1)-th child.",
        ],
        correctness:
            "The leaves are filled from the sorted, deduplicated key sequence, so their concatenation is exactly that sequence. When a parent is created it takes the first key of every child after the first as a separator; a probe below that key descends into the earlier child and a probe at or above it into the later one, so the routing is correct by construction. Each level groups strictly fewer nodes than the one below whenever more than one node remains, so the loop reaches a single root and the height is finite. Because children are only ever attached once, the parent links form a tree.",
        complexityRationale:
            "Sorting dominates at O(n log n); deduplication and leaf packing are linear. Each level holds fewer nodes than the one below, so the total packing work is bounded by a geometric series, O(n). The nodes and the replayed frames are linear in their count.",
        uses: [
            "Bulk-loading database indexes after an import",
            "Building sorted files and SSTables for storage engines",
            "Loading spatial or time-series indexes from sorted data",
            "Teaching why packed trees waste less space than inserted ones",
        ],
        references: [
            "D. Comer, 'The Ubiquitous B-Tree', ACM Computing Surveys 11 (1979)",
            "H. Garcia-Molina, J. Ullman, J. Widom, Database Systems: The Complete Book, Chapter 10",
            "R. Bayer and E. McCreight, 'Organization and Maintenance of Large Ordered Indices', Acta Informatica 1 (1972)",
        ],
        workedExample:
            "With keys 10, 20, 5, 30, 15, 25, 35, 40, 8, 12, 18, 22 and order 4, the sorted unique keys are 5, 8, 10, 12, 15, 18, 20, 22, 25, 30, 35, 40. Three keys per leaf give four leaves: [5|8|10], [12|15|18], [20|22|25], [30|35|40]. Grouping four children under one parent stores the first key of children two through four, so the root is [12|20|30]. A probe for 22 is routed right of 20 but left of 30, landing in the third leaf, which contains it.",
    },
};

export default module;
