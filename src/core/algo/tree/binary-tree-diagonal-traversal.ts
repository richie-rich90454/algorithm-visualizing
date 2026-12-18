/**
 * binary-tree-diagonal-traversal.ts - Diagonal Traversal of a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A diagonal of a binary tree groups nodes that lie on the same line of slope
 * -1: following right children stays on the diagonal, while every left child
 * starts the next one. Equivalently, a node's diagonal is the number of left
 * edges on the path from the root. Emitting diagonals from 0 upward visits the
 * tree in the order used by the classic diagonal traversal, which is useful
 * for printing a matrix-shaped view of a tree and for level-based problems
 * where only the left moves change the row.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node is assigned once and emitted once
 *   Space: O(n) for the diagonal groups and the tree entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node currently being walked is YELLOW (comparing).
 *   - Nodes already assigned to a diagonal are BLUE (visited).
 *   - A left child that opens the next diagonal is ORANGE (highlight).
 *   - A completed diagonal turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Right edges preserve the diagonal index; left edges increase it by one.
 *   - Diagonals are disjoint and together contain every node.
 *   - The number of diagonals equals the height of the tree when only left
 *     moves are counted, that is, one plus the maximum left-edge count.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface TreeNode {
    id: string;
    left?: TreeNode | null;
    right?: TreeNode | null;
}

interface TreeTask {
    root?: TreeNode | null;
}

const DEFAULT_ROOT: TreeNode = {
    id: "A",
    left: {
        id: "B",
        left: { id: "D" },
        right: { id: "E", left: { id: "H" } },
    },
    right: {
        id: "C",
        left: { id: "F" },
        right: { id: "G", left: { id: "I" } },
    },
};

interface FlatNode {
    id: string;
    parent: string | null;
    side: "left" | "right" | "root";
    depth: number;
    left: string | null;
    right: string | null;
}

function flatten(root: TreeNode): FlatNode[] {
    const result: FlatNode[] = [];
    const seen = new Set<string>();
    const stack: Array<{
        node: TreeNode;
        parent: string | null;
        side: FlatNode["side"];
        depth: number;
    }> = [{ node: root, parent: null, side: "root", depth: 0 }];
    while (stack.length > 0) {
        const { node, parent, side, depth } = stack.pop() as {
            node: TreeNode;
            parent: string | null;
            side: FlatNode["side"];
            depth: number;
        };
        if (seen.has(node.id)) {
            continue;
        }
        seen.add(node.id);
        result.push({
            id: node.id,
            parent,
            side,
            depth,
            left: node.left ? node.left.id : null,
            right: node.right ? node.right.id : null,
        });
        if (node.right) {
            stack.push({ node: node.right, parent: node.id, side: "right", depth: depth + 1 });
        }
        if (node.left) {
            stack.push({ node: node.left, parent: node.id, side: "left", depth: depth + 1 });
        }
    }
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeTask | null) ?? {};
    const root = task.root ?? DEFAULT_ROOT;
    const flat = flatten(root);
    const byId = new Map(flat.map((node) => [node.id, node]));
    const diagonal = new Map<string, number>();
    const nodeState = new Map<string, EntityState>(flat.map((node) => [node.id, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = flat.map((node) => ({
            id: `node-${node.id}`,
            type: "node" as const,
            label: node.id,
            value: node.id,
            state: nodeState.get(node.id) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: node.parent === null ? "root" : `node-${node.parent}`,
                side: node.side,
                depth: node.depth,
                diagonal: diagonal.get(node.id) ?? -1,
            },
        }));
        const edges: VisualEdge[] = flat
            .filter((node) => node.parent !== null)
            .map((node) => {
                const id = `edge-${node.parent}-${node.id}`;
                return {
                    id,
                    sourceId: `node-${node.parent}`,
                    targetId: `node-${node.id}`,
                    label: node.side,
                    state: edgeState.get(id) ?? "idle",
                    directed: false,
                };
            });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
    };

    yield snapshot(`Read the binary tree: ${flat.length} nodes rooted at ${root.id}.`, 0, {
        nodes: flat.length,
    });

    const groups = new Map<number, string[]>();
    const stack: Array<{ id: string; diagonal: number }> = [{ id: root.id, diagonal: 0 }];
    nodeState.set(root.id, "comparing");
    yield snapshot(`Start the root ${root.id} on diagonal 0.`, 1, {
        node: root.id,
        diagonal: 0,
        pending: stack.length,
    });

    while (stack.length > 0) {
        const { id, diagonal: start } = stack.pop() as { id: string; diagonal: number };
        let current: string | null = id;
        let currentDiagonal = start;
        while (current !== null) {
            if (diagonal.has(current)) break; // cyclic or shared right links
            const node = byId.get(current) as FlatNode;
            if (!groups.has(currentDiagonal)) {
                groups.set(currentDiagonal, []);
            }
            groups.get(currentDiagonal)?.push(current);
            diagonal.set(current, currentDiagonal);
            nodeState.set(current, "comparing");
            yield snapshot(`Walk right: ${current} belongs to diagonal ${currentDiagonal}.`, 2, {
                node: current,
                diagonal: currentDiagonal,
                groupSize: groups.get(currentDiagonal)?.length ?? 0,
            });

            if (node.left !== null) {
                stack.push({ id: node.left, diagonal: currentDiagonal + 1 });
                nodeState.set(node.left, "highlight");
                yield snapshot(
                    `The left child ${node.left} opens diagonal ${currentDiagonal + 1}.`,
                    3,
                    { node: node.left, diagonal: currentDiagonal + 1, pending: stack.length },
                );
            }
            nodeState.set(current, "visited");
            current = node.right;
        }
    }

    const order: string[] = [];
    const diagonals: string[][] = [];
    const sorted = [...groups.keys()].sort((a, b) => a - b);
    for (const index of sorted) {
        const group = groups.get(index) as string[];
        yield snapshot(`Process diagonal ${index} with ${group.length} node(s).`, 4, {
            diagonal: index,
            size: group.length,
        });
        for (const id of group) {
            order.push(id);
            nodeState.set(id, "sorted");
        }
        diagonals.push([...group]);
        yield snapshot(`Append diagonal ${index}: ${group.join(", ")}.`, 5, {
            diagonal: index,
            order: [...order],
        });
    }

    yield snapshot(`Done: ${diagonals.length} diagonal(s) in order ${order.join(", ")}.`, 6, {
        diagonals,
        order,
        nodes: flat.length,
    });
}

const module: AlgorithmModule = {
    id: "binary-tree-diagonal-traversal",
    name: "Binary Tree Diagonal Traversal",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { root: DEFAULT_ROOT },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree",
        "start with the root on diagonal 0",
        "walk right along the same diagonal",
        "push each left child onto the next diagonal",
        "process diagonals in increasing order",
        "append each diagonal's nodes to the output",
        "done: the diagonal order",
    ],
    education: {
        intuition:
            "Imagine tilting the tree so that right edges run horizontally. Nodes on the same horizontal line form a diagonal. Walking right keeps you on the line, and taking a left child drops you to the next line. Collecting the lines from the top down gives a traversal that reads the tree like the rows of a sheared matrix.",
        invariants: [
            "A node's diagonal equals the number of left edges on its root path.",
            "Every right child has the same diagonal as its parent.",
            "Every left child has exactly one more diagonal than its parent.",
        ],
        correctness:
            "The walk starts at the root with diagonal 0. For each node it records the node on the current diagonal, then follows the right child with the same index and queues the left child with index plus one. By induction every queued node has the correct left-edge count, and every node is reached exactly once. Processing the recorded groups in increasing index therefore emits all nodes grouped by diagonal, in the intended order.",
        complexityRationale:
            "Each node is assigned to exactly one group and emitted exactly once, so the work is linear in the number of nodes. The groups, the diagonal map, and the entity lists each hold n entries, giving O(n) space.",
        uses: [
            "Printing a binary tree as a compact slanted diagram",
            "Grouping nodes by left-edge count in tree DP",
            "Teaching the relationship between tree shape and diagonal indices",
        ],
        references: [
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, 4th ed., MIT Press, 2022",
            "D. E. Knuth, The Art of Computer Programming, Volume 1: Fundamental Algorithms, Addison-Wesley, 1997",
            "A. V. Aho, J. E. Hopcroft, and J. D. Ullman, The Design and Analysis of Computer Algorithms, Addison-Wesley, 1974",
        ],
        workedExample:
            "For the tree A with left B and right C, C with left F and right G, and G with left I: diagonal 0 is A, C, G; diagonal 1 is B, F, I; diagonal 2 is the left child of B if it exists. The output starts A, C, G, B, F, I, which is exactly the order produced by grouping on left-edge count.",
    },
};

export default module;
