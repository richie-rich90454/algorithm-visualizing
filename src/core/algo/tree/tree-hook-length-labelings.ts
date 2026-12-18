/**
 * tree-hook-length-labelings.ts - Counting Increasing Labelings of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An increasing labeling of a rooted tree assigns the labels 1..n to the
 * vertices so that every parent receives a smaller label than each of its
 * children. Equivalently it is a linear extension of the tree order. The
 * hook-length formula for trees counts them as
 *
 *     n! / product of subtree sizes.
 *
 * Each vertex v contributes its subtree size as a "hook", because in any
 * increasing labeling the vertices of T_v must occupy a set of size |T_v|
 * whose smallest element is reserved for v.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass plus the factorial
 *   Space: O(n) for the children lists and subtree sizes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex currently being sized is YELLOW (comparing).
 *   - Finished subtrees are GREEN (sorted).
 *   - The running hook product is shown in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path rooted at one end has exactly one increasing labeling.
 *   - A star rooted at the center has (n - 1)! increasing labelings.
 *   - The count always divides n! exactly.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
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
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    let root = ids[0] ?? "";
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent === null) {
            root = id;
        } else {
            children.get(parent)?.push(id);
        }
    }

    const order: string[] = [];
    const stack: string[] = [root];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    order.reverse();

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap(`Root the tree at ${root} and list its children.`, 0, { root, n: ids.length });

    const size = new Map<string, number>();
    let hook = 1;
    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        let subtree = 1;
        for (const child of children.get(vertex) ?? []) {
            subtree += size.get(child) ?? 0;
        }
        size.set(vertex, subtree);
        yield snap(`Subtree of ${vertex} contains ${subtree} vertices.`, 1, {
            vertex,
            size: subtree,
        });
        hook *= subtree;
        if (node) {
            node.state = "sorted";
        }
        yield snap(`Multiply the hook product by ${subtree}: it is now ${hook}.`, 2, {
            vertex,
            hook,
        });
    }

    let numerator = 1;
    for (let i = 2; i <= ids.length; i += 1) {
        numerator *= i;
    }
    yield snap(`The numerator is ${ids.length}! = ${numerator}.`, 3, { numerator });

    const count = hook === 0 ? 0 : numerator / hook;
    yield snap(`Divide: ${numerator} / ${hook} = ${count}.`, 4, { count });

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`There are ${count} increasing labelings of this tree.`, 5, {
        count,
        hook,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every increasing labeling restricts to an increasing labeling of each subtree. Inside a subtree of s vertices the labels form an arbitrary s-element set, but the root must take the smallest of them. Counting set choices and dividing by the hook of each vertex leaves exactly n! divided by the product of subtree sizes.",
        invariants: [
            "Subtree sizes are fixed once the root is chosen; they do not depend on the labeling.",
            "In every increasing labeling, each vertex is the minimum label of its subtree.",
            "The hook product always divides n! because the count is an integer.",
        ],
        correctness:
            "Choose the set of labels for each subtree top-down. A subtree of size s receives any s labels from the remaining pool, and its root must be the smallest of that set, which is forced. Multiplying the available choices at every vertex gives n! / product of subtree sizes, the standard hook-length formula for posets that are trees.",
        complexityRationale:
            "A single post-order traversal computes every subtree size, and each vertex is touched once. The factorial is a linear loop, so both time and space are linear in n.",
        uses: [
            "Counting valid evaluation orders for dependency graphs shaped like trees",
            "Counting heap orderings of a fixed binary tree shape",
            "Sanity checks for random generation of increasing trees",
            "Teaching the hook-length formula on the simplest poset family",
        ],
        references: [
            "D. E. Knuth, The Art of Computer Programming, Vol. 3: Sorting and Searching, 1998",
            "B. Sagan, Combinatorics: The Art of Counting, 2020",
            "R. P. Stanley, Enumerative Combinatorics, Vol. 2, 1999",
        ],
        workedExample:
            "On the path A-B-C rooted at A the subtree sizes are 3, 2, and 1, so the hook product is 6 and 3! / 6 = 1: the only increasing labeling is A < B < C. On a star with a center and three leaves the sizes are 4, 1, 1, 1, giving 4! / 4 = 6, matching the six orders of the leaves.",
    },
    id: "tree-hook-length-labelings",
    name: "Tree Hook-Length Labelings",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and list the children of every vertex",
        "for v in post-order: size[v] <- 1 + sum of size[child]",
        "hook <- hook * size[v] for every vertex v",
        "numerator <- n factorial",
        "count <- numerator / hook",
        "return count as the number of increasing labelings",
    ],
};

export default module;
