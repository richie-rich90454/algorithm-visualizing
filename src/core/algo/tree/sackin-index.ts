/**
 * sackin-index.ts – Sackin Index of a Rooted Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Sackin index measures how unbalanced a rooted tree is. It is the sum of
 * the depths of all leaves, where the root sits at depth 0. A perfectly
 * balanced tree keeps every leaf shallow, so its index is small; a caterpillar
 * that strings leaves along a long spine pushes leaves deep, so its index is
 * large. The index is a standard shape statistic in phylogenetics, where it is
 * used to test whether an inferred tree is more balanced than chance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node currently being expanded is YELLOW (comparing).
 *   - Children whose depth was just assigned are ORANGE (visited).
 *   - Leaves that contributed to the total are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equivalent form: sum over all nodes of their depth, since every node
 *     lies on a root-to-leaf path and contributes once per leaf below it.
 *   - For a path on n nodes the index is n-1; for a star it is n-1 as well,
 *     while a balanced binary tree has index about n log n / 2.
 *   - The normalized index divides by the number of leaves so trees of
 *     different sizes can be compared.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

/**
 * The Sackin index generator.
 *
 * @param input `{ parentMap, ids, root? }` describing a rooted tree.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            parentMap?: Record<string, string | null>;
            ids?: string[];
            root?: string;
        } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    // Children lists drive the top-down walk.
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [child, parent] of parentMap) {
        if (parent && children.has(parent) && children.has(child)) {
            children.get(parent)?.push(child);
        }
    }

    const root = task.root ?? ids.find((id) => !parentMap.get(id)) ?? ids[0];

    let step = 0;
    const emit = (message: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    // Frame 0: the untouched tree.
    yield emit(`Root the tree at ${root ?? "(none)"} and set its depth to 0.`, 0, {
        sackin: 0,
        leaves: 0,
        maxDepth: 0,
    });

    if (!root) {
        yield emit("Empty tree – the Sackin index is 0.", 5, {
            sackin: 0,
            leaves: 0,
            maxDepth: 0,
        });
        return;
    }

    const depth = new Map<string, number>([[root, 0]]);
    const queue: string[] = [root];
    let total = 0;
    let leaves = 0;
    let maxDepth = 0;

    while (queue.length > 0) {
        const current = queue.shift() as string;
        const currentDepth = depth.get(current) ?? 0;
        const node = nodeById.get(`node-${current}`);
        if (node) {
            node.state = "comparing";
        }
        yield emit(`Visit ${current} at depth ${currentDepth}.`, 1, {
            sackin: total,
            leaves,
            maxDepth,
            current,
            depth: currentDepth,
        });

        const kids = children.get(current) ?? [];
        if (kids.length === 0) {
            total += currentDepth;
            leaves += 1;
            maxDepth = Math.max(maxDepth, currentDepth);
            if (node) {
                node.state = "sorted";
            }
            yield emit(
                `Leaf ${current} contributes depth ${currentDepth}; running total ${total}.`,
                3,
                { sackin: total, leaves, maxDepth, current, depth: currentDepth },
            );
        } else {
            for (const kid of kids) {
                if (depth.has(kid)) continue;
                depth.set(kid, currentDepth + 1);
                queue.push(kid);
                const kidNode = nodeById.get(`node-${kid}`);
                if (kidNode) {
                    kidNode.state = "visited";
                }
            }
            if (node) {
                node.state = "visited";
            }
            yield emit(`Assign depth ${currentDepth + 1} to children [${kids.join(", ")}].`, 2, {
                sackin: total,
                leaves,
                maxDepth,
                current,
                depth: currentDepth,
            });
        }
    }

    yield emit("Every node has been visited once.", 4, { sackin: total, leaves, maxDepth });
    yield emit(`Sackin index = ${total} over ${leaves} leaves (height ${maxDepth}).`, 5, {
        sackin: total,
        leaves,
        maxDepth,
    });
}

/** The Sackin index module, registered with the engine. */
const module: AlgorithmModule = {
    id: "sackin-index",
    name: "Sackin Index",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and set the root depth to zero",
        "visit each node from the root downward",
        "give every child depth = parent depth + 1",
        "when a node has no children, add its depth to the total",
        "continue until every node has been visited",
        "done: the Sackin index is the total leaf depth",
    ],
    education: {
        intuition:
            "The Sackin index adds up how far every leaf sits from the root. Deep leaves mean an unbalanced, stringy tree; shallow leaves mean a bushy, balanced one. Walking the tree once and accumulating depths is all it takes.",
        invariants: [
            "After a node is expanded, every child has depth exactly one more than its parent.",
            "The running total equals the sum of the depths of all leaves visited so far.",
            "The queue always holds nodes whose depth is already known.",
        ],
        correctness:
            "The walk reaches every node exactly once because the parent pointers form a tree rooted at the chosen root. Each leaf is counted exactly once, and its stored depth is the length of the unique root-to-leaf path, so the accumulated total is precisely the sum of leaf depths, which is the definition of the Sackin index.",
        complexityRationale:
            "Each node enters and leaves the queue once and each edge is followed once, so the walk is linear. The depth map, children lists, and queue all hold O(V) entries.",
        uses: [
            "Testing whether a phylogenetic tree is more balanced than a random tree",
            "Comparing tree shapes in evolutionary biology",
            "Measuring the skew of recursive divide-and-conquer trees",
        ],
        references: [
            "Sackin, M. J. (1972). Good and bad phenograms. Systematic Zoology 21, 225-226.",
            "Blum, M. G. B. and Francois, O. (2006). Which random processes describe the tree of life? Systematic Biology 55, 685-691.",
            "Shao, K.-T. and Sokal, R. R. (1990). Tree balance. Systematic Zoology 39, 266-276.",
        ],
        workedExample:
            "For the tree A-(B, C) with B-(D, E), C-F, and E-G-H: depths are A=0, B=1, C=1, D=2, E=2, F=2, G=3, H=4. The leaves are D, F, and H, so the Sackin index is 2 + 2 + 4 = 8.",
    },
};

export default module;
