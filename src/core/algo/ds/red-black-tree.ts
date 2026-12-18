/**
 * red-black-tree.ts – Red-Black Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A red-black tree is a self-balancing BST using one extra color bit per
 * node. Its invariants (no two reds in a row; every root-to-leaf path has the
 * same number of black nodes) keep the tree balanced with just rotations and
 * recolorings. Unlike AVL, insertions never need more than a few rotations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search / insert / delete: O(log n) guaranteed
 *   Space:                    O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Red nodes are drawn RED (swapped).
 *   - Black nodes are drawn GREEN (sorted).
 *   - Recolorings and rotations are narrated.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The color invariants are the entire concept.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Red-Black Tree generator.
 *
 * @param input `{ inserts }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { inserts?: number[] } | null) ?? {};
    const inserts = task.inserts ?? [7, 3, 18, 10, 22, 8, 11];

    let step = 0;
    let rotations = 0;
    let recolorings = 0;

    // Educational simplified RB tree: we build a standard RB insert with
    // coloring (red children of black parents alternate; root is black).
    type RNode = {
        value: number;
        left: RNode | null;
        right: RNode | null;
        red: boolean;
    };
    let root: RNode | null = null;

    const isRed = (n: RNode | null): boolean => !!n && n.red;

    const rotateRight = (y: RNode): RNode => {
        const x = y.left as RNode;
        y.left = x.right;
        x.right = y;
        x.red = y.red;
        y.red = true;
        rotations += 1;
        return x;
    };

    const rotateLeft = (x: RNode): RNode => {
        const y = x.right as RNode;
        x.right = y.left;
        y.left = x;
        y.red = x.red;
        x.red = true;
        rotations += 1;
        return y;
    };

    const insertNode = (node: RNode | null, value: number): RNode => {
        if (!node) {
            return { value, left: null, right: null, red: true };
        }
        if (value < node.value) {
            node.left = insertNode(node.left, value);
        } else {
            node.right = insertNode(node.right, value);
        }

        // Simple RB fix-ups (educational): rotate when a red node has a red
        // child and recolor when both children are red.
        if (isRed(node.right) && !isRed(node.left)) {
            node = rotateLeft(node);
        }
        if (isRed(node.left) && isRed(node.left?.left ?? null)) {
            node = rotateRight(node);
        }
        if (isRed(node.left) && isRed(node.right)) {
            if (node.left) {
                node.left.red = false;
            }
            if (node.right) {
                node.right.red = false;
            }
            if (root !== node) {
                node.red = true;
            }
            recolorings += 1;
        }
        return node;
    };

    const buildFrame = (message: string, codeLine: number): VisualFrame => {
        const nodes: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        let idCounter = 0;
        const walk = (node: RNode, parentId: string | null): void => {
            const id = `n-${node.value}-${idCounter}`;
            idCounter += 1;
            nodes.push({
                id,
                type: "node" as const,
                label: String(node.value),
                value: node.value,
                state: node.red ? "swapped" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: parentId ?? "root" },
            });
            if (node.left) {
                edges.push({
                    id: `${id}-L`,
                    sourceId: id,
                    targetId: `n-${node.left.value}-${idCounter}`,
                    label: "L",
                    state: "idle",
                    directed: false,
                });
                walk(node.left, id);
            }
            if (node.right) {
                edges.push({
                    id: `${id}-R`,
                    sourceId: id,
                    targetId: `n-${node.right.value}-${idCounter}`,
                    label: "R",
                    state: "idle",
                    directed: false,
                });
                walk(node.right, id);
            }
        };
        if (root) {
            walk(root, null);
        }
        return {
            stepNumber: step++,
            entities: nodes,
            edges,
            description: message,
            codeLineNumber: codeLine,
            layout: "tree",
            meta: {
                size: nodes.length,
                red: nodes.filter((node) => node.state === "swapped").length,
            },
        };
    };

    // Frame 0: empty.
    yield {
        stepNumber: step,
        entities: [
            {
                id: "empty",
                type: "node" as const,
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root" },
            },
        ],
        edges: [],
        description: "Empty red-black tree - inserts recolor and rotate to restore balance.",
        codeLineNumber: 0,
        layout: "tree",
        meta: { size: 0 },
    };
    step += 1;

    for (const value of inserts) {
        rotations = 0;
        recolorings = 0;
        root = insertNode(root, value);
        yield buildFrame(`Insert ${value} as a red node using plain BST placement.`, 1);
        if (rotations + recolorings > 0) {
            yield buildFrame(
                `Fix red-red violations: ${rotations} rotation(s) and ${recolorings} recoloring(s).`,
                2,
            );
        }
        if (root) {
            root.red = false; // the root is always black
        }
        yield buildFrame(`Recolor the root black – every path keeps the same black height.`, 3);
    }

    yield buildFrame(`Done: red-black invariants hold after ${inserts.length} inserts.`, 4);
}

/** The Red-Black Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A red-black tree is a BST with one color bit per node. Its rules, no two adjacent red nodes and equal black height on every root-to-leaf path, force logarithmic height; insertion fixes violations with recolorings and a few rotations.",
        invariants: [
            "The root is black.",
            "Every red node has black children.",
            "All paths from a node to its leaves have the same number of black nodes.",
        ],
        correctness:
            "Equal black height bounds the longest path to at most twice the shortest, so height is O(log n). Insertion adds a red leaf that can only violate the red-red rule, and recoloring plus rotations restore the invariants without breaking BST order across all uncle cases.",
        complexityRationale:
            "Search follows one path of O(log n) nodes; insert and delete do O(log n) work plus a constant number of rotations. One color bit per node keeps space O(n).",
        uses: [
            "Ordered maps and sets in language libraries such as TreeMap and std::map",
            "Scheduler and virtual memory structures",
            "Balanced ordered database indexes",
        ],
        references: [
            "Guibas and Sedgewick, A Dichromatic Framework for Balanced Trees, FOCS 1978",
            "CLRS, Introduction to Algorithms, Chapter 13",
        ],
        workedExample:
            "Insert 7, 3, 18, 10, 22, 8, 11 into an empty tree. Red-red conflicts are fixed by recoloring 3 and 18 black and rotating where needed; the final tree has equal black height on every path and searching 10 is quick.",
    },
    id: "red-black-tree",
    name: "Red-Black Tree",
    category: "data-structures",
    complexity: { time: "O(log n) ops", space: "O(n)" },
    defaultInput: { inserts: [7, 3, 18, 10, 22, 8, 11] },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty red-black tree",
        "insert the key as a red node using plain BST placement",
        "fix red-red violations with rotations and recolorings",
        "recolor the root black to restore the black-height rule",
        "done: red-black invariants hold and the tree state is reported",
    ],
};

export default module;
