/**
 * binary-tree-zigzag-traversal.ts - Zigzag Level Order of a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A level-order traversal visits the tree one depth at a time. The zigzag
 * variant alternates the direction of each level: the root's level is read
 * left to right, the next right to left, then left to right again. It is the
 * standard way to render a tree as a serpentine ribbon and it shows up in
 * problems that ask for a tree's levels in alternating order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - every node enters and leaves the queue once
 *   Space: O(w) for the queue, where w is the maximum level width
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being dequeued is YELLOW (comparing).
 *   - The current level is BLUE (visited).
 *   - Children waiting in the queue are ORANGE (highlight).
 *   - Levels already emitted are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every level contains exactly the nodes at one depth.
 *   - The concatenation of the levels is a permutation of all nodes.
 *   - Reversing a level never changes which nodes it contains.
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
        left: { id: "D", left: { id: "H" }, right: { id: "I" } },
        right: { id: "E" },
    },
    right: {
        id: "C",
        left: { id: "F" },
        right: { id: "G" },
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
    const nodeState = new Map<string, EntityState>(flat.map((node) => [node.id, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    const emitted = new Set<string>();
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

    const queue: string[] = [root.id];
    // Guard against cyclic or shared child links so the sweep always terminates.
    const reached = new Set<string>([root.id]);
    nodeState.set(root.id, "highlight");
    yield snapshot(`Enqueue the root ${root.id}.`, 1, { queue: [...queue] });

    const levels: string[][] = [];
    const order: string[] = [];
    let leftToRight = true;

    while (queue.length > 0) {
        const width = queue.length;
        const level: string[] = [];
        for (let i = 0; i < width; i += 1) {
            const id = queue.shift() as string;
            const node = byId.get(id) as FlatNode;
            nodeState.set(id, "comparing");
            level.push(id);
            for (const child of [node.left, node.right]) {
                if (child !== null && !reached.has(child)) {
                    reached.add(child);
                    queue.push(child);
                    nodeState.set(child, "highlight");
                    edgeState.set(`edge-${id}-${child}`, "active");
                }
            }
            yield snapshot(`Dequeue ${id} at depth ${node.depth} and enqueue its children.`, 2, {
                node: id,
                level: [...level],
                queue: [...queue],
                direction: leftToRight ? "left-to-right" : "right-to-left",
            });
            nodeState.set(id, "visited");
        }

        if (!leftToRight) {
            level.reverse();
        }
        yield snapshot(
            leftToRight
                ? `Level ${levels.length} stays left to right: ${level.join(", ")}.`
                : `Level ${levels.length} is reversed to right to left: ${level.join(", ")}.`,
            3,
            { level: [...level], direction: leftToRight ? "left-to-right" : "right-to-left" },
        );

        levels.push([...level]);
        for (const id of level) {
            order.push(id);
            emitted.add(id);
            nodeState.set(id, "sorted");
        }
        for (const node of flat) {
            if (node.parent === null) continue;
            const id = `edge-${node.parent}-${node.id}`;
            edgeState.set(id, emitted.has(node.parent) && emitted.has(node.id) ? "path" : "active");
        }
        yield snapshot(`Append level ${levels.length - 1} to the output.`, 4, {
            levels: levels.length,
            order: [...order],
        });
        leftToRight = !leftToRight;
    }

    yield snapshot("The queue is empty, so every level has been emitted.", 5, {
        levels: levels.length,
        order: [...order],
    });
    yield snapshot(
        `Done: ${levels.length} zigzag level(s): ${levels.map((level) => level.join("")).join(" | ")}.`,
        6,
        {
            levels,
            order,
        },
    );
}

const module: AlgorithmModule = {
    id: "binary-tree-zigzag-traversal",
    name: "Binary Tree Zigzag Traversal",
    category: "tree",
    complexity: { time: "O(n)", space: "O(w)" },
    defaultInput: { root: DEFAULT_ROOT },
    visualType: "tree",
    run,
    pseudocode: [
        "read the binary tree",
        "enqueue the root",
        "dequeue a node, append it to the level, enqueue its children",
        "reverse the level when the direction is right to left",
        "append the level to the output and flip the direction",
        "repeat until the queue is empty",
        "done: levels in zigzag order",
    ],
    education: {
        intuition:
            "Read the tree one floor at a time, but snake the reading direction: left to right on the first floor, right to left on the second, and so on. A queue still supplies the nodes in level order; only the order in which a finished level is written down changes. That is why the algorithm is just breadth-first search plus a per-level reversal.",
        invariants: [
            "Before a level starts, the queue holds exactly the nodes of that level, in left-to-right order.",
            "Every node is dequeued exactly once, and its children are enqueued in left-to-right order.",
            "Reversing a level preserves its set of nodes, so the union of levels is unchanged.",
        ],
        correctness:
            "Breadth-first search visits nodes in nondecreasing depth, and processing exactly the current queue length separates one depth from the next. Each level therefore contains precisely the nodes at that depth. Reversing alternate levels only changes their order, not their contents, so concatenating them yields every node exactly once in the requested zigzag order.",
        complexityRationale:
            "Each node is enqueued once and dequeued once, so the total work is linear. The queue never holds more than one level plus the next level's frontier, bounded by the maximum width w, and the level buffers are released after each level, giving O(w) auxiliary space.",
        uses: [
            "Rendering a tree as a serpentine ribbon or compact diagram",
            "Alternating scan directions in level-based tree problems",
            "Teaching how a queue encodes breadth-first order",
        ],
        references: [
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, 4th ed., MIT Press, 2022",
            "R. Sedgewick and K. Wayne, Algorithms, 4th ed., Addison-Wesley, 2011",
            "D. E. Knuth, The Art of Computer Programming, Volume 1: Fundamental Algorithms, Addison-Wesley, 1997",
        ],
        workedExample:
            "On the tree A(B(D, E), C(F, G)) the levels are [A], [B, C], [D, E, F, G]. Zigzag output is A, then C, B, then D, E, F, G. The third level is not reversed because the direction flips once per level.",
    },
};

export default module;
