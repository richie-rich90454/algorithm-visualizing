/**
 * van-emde-boas-layout.ts – Van Emde Boas Memory Layout
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A complete binary tree stored in breadth-first order has a poor memory
 * layout: a root-to-leaf search touches a different cache line at almost every
 * level. The van Emde Boas layout fixes this by cutting the tree at half its
 * height. The top subtree is stored first, then each of the bottom subtrees is
 * stored recursively. Every subtree then occupies one contiguous block, so a
 * search that descends into a subtree keeps touching the same region of memory.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to produce the layout
 *   Space: O(n) for the order and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subtree currently being laid out is YELLOW (comparing).
 *   - Nodes already written to the layout are GREEN (sorted).
 *   - The remaining tree is GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every recursive subtree occupies a contiguous range of the layout.
 *   - The root of each subtree is the first entry of its range.
 *   - The layout is cache-oblivious: it never mentions a cache line size.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    values?: number[];
    size?: number;
}

/** All node indices of the complete subtree of the given height rooted at `root`. */
function subtreeIndices(root: number, height: number): number[] {
    const out: number[] = [];
    for (let depth = 0; depth < height; depth += 1) {
        const first = (root + 1) * 2 ** depth - 1;
        for (let offset = 0; offset < 2 ** depth; offset += 1) {
            out.push(first + offset);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    let values: number[] = [];
    if (Array.isArray(task.values) && task.values.length > 0) {
        const height = Math.floor(Math.log2(task.values.length + 1));
        const size = 2 ** height - 1;
        values = task.values.slice(0, size).map((value) => Number(value));
    } else {
        const requested = Math.max(1, Math.min(31, Math.floor(task.size ?? 15)));
        const height = Math.floor(Math.log2(requested + 1));
        const size = 2 ** height - 1;
        values = Array.from({ length: size }, (_, index) => index + 1);
    }
    if (values.length === 0) {
        values = [1];
    }
    const total = values.length;
    const height = Math.round(Math.log2(total + 1));

    const nodes: VisualEntity[] = values.map((value, index) => ({
        id: `n-${index}`,
        type: "node",
        label: String(value),
        value,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            parentId: index === 0 ? "root" : String(Math.floor((index - 1) / 2)),
            index,
            value,
        },
    }));

    const order: number[] = [];
    const placed = new Set<number>();
    let step = 0;

    const frame = (
        line: number,
        description: string,
        active: Set<number>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const index = Number(node.metadata.index);
            let state: EntityState = "unvisited";
            if (placed.has(index)) {
                state = "sorted";
            }
            if (active.has(index)) {
                state = "comparing";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                height,
                placed: placed.size,
                total,
                order: order.join(","),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Complete binary tree of height ${height} (${total} nodes); begin the recursive layout.`,
        new Set([0]),
    );

    const layout = function* (root: number, treeHeight: number): Generator<VisualFrame, void, unknown> {
        if (treeHeight <= 0) {
            return;
        }
        if (treeHeight === 1) {
            order.push(root);
            placed.add(root);
            yield frame(4, `Height 1 subtree at node ${root} occupies one slot.`, new Set([root]));
            return;
        }
        const topHeight = Math.floor(treeHeight / 2);
        const bottomHeight = treeHeight - topHeight;
        const bottomCount = 2 ** topHeight;
        const topSize = 2 ** topHeight - 1;

        yield frame(
            1,
            `Height ${treeHeight} at node ${root}: top height ${topHeight}, bottom height ${bottomHeight}.`,
            new Set(subtreeIndices(root, treeHeight)),
            { topHeight, bottomHeight, topSize },
        );

        yield* layout(root, topHeight);

        yield frame(
            2,
            `Top subtree occupies slots ${order.length - topSize} through ${order.length - 1}.`,
            new Set(subtreeIndices(root, treeHeight)),
            { topSize },
        );

        for (let index = 0; index < bottomCount; index += 1) {
            const bottomRoot = (root + 1) * 2 ** topHeight - 1 + index;
            yield frame(
                3,
                `Lay out bottom subtree ${index + 1} of ${bottomCount} at node ${bottomRoot}.`,
                new Set(subtreeIndices(bottomRoot, bottomHeight)),
                { bottom: index, bottomRoot },
            );
            yield* layout(bottomRoot, bottomHeight);
        }

        yield frame(
            4,
            `Subtree at node ${root} occupies ${2 ** treeHeight - 1} contiguous slots.`,
            new Set(subtreeIndices(root, treeHeight)),
        );
    };

    yield* layout(0, height);

    yield frame(
        5,
        `Done: van Emde Boas order is [${order.join(", ")}].`,
        new Set(nodes.map((node) => Number(node.metadata.index))),
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "van-emde-boas-layout",
    name: "Van Emde Boas Layout",
    category: "data-structures",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { size: 15 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with a complete binary tree of height h",
        "split h into a top part and a bottom part",
        "lay out the top subtree first as one contiguous block",
        "lay out each bottom subtree in order, recursively",
        "a subtree of height k occupies exactly 2^k - 1 contiguous slots",
        "done: the recursion order is the van Emde Boas layout",
    ],
    education: {
        intuition:
            "Memory is faster when accesses stay close together. A binary tree in breadth-first order spreads each root-to-leaf path across the whole array. Cutting the tree in half and storing the top half first, then each bottom half recursively, keeps every subtree in one contiguous block, so a descent into a subtree reads a compact region at every scale.",
        invariants: [
            "Each recursive call writes exactly 2^h - 1 nodes for a subtree of height h.",
            "The nodes of any recursive subtree occupy one contiguous range of the layout.",
            "The root of a subtree is the first node in its range.",
        ],
        correctness:
            "Induction on the height. A height-1 subtree is one node and one slot. For height h, the top subtree has height floor(h/2) and the bottom level has 2^floor(h/2) subtrees of height ceil(h/2). By induction each child block is contiguous and correctly sized. Writing the top block and then the bottom blocks back to back gives 2^floor(h/2)-1 plus 2^floor(h/2) times 2^ceil(h/2)-1, which equals 2^h - 1. Every subtree is therefore contiguous, and its root is written first.",
        complexityRationale:
            "Each node is appended exactly once, so the recursion does O(n) work. The recursion depth is O(log n) because the height is halved at every level, and the order array stores n entries.",
        uses: [
            "Cache-oblivious binary search trees",
            "Recursive data layouts in external memory",
            "Teaching locality without cache parameters",
        ],
        references: [
            "P. van Emde Boas, Preserving order in a forest in less than logarithmic time and linear space, Information Processing Letters, 1977",
            "Frigo, Leiserson, Prokop, and Ramachandran, Cache-Oblivious Algorithms, FOCS 1999",
        ],
        workedExample:
            "For a height-4 tree (15 nodes), the top subtree has height 2 and holds nodes 0, 1, 2. The four bottom subtrees each have height 2 and hold three nodes, for example 3, 7, 8. The layout starts 0, 1, 2, then 3, 7, 8, then the next bottom subtree, and so on. Every subtree, including each three-node bottom subtree, appears in three consecutive slots.",
    },
};

export default module;
