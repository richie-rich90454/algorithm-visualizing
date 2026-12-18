/**
 * number-of-ways-to-build-rooms-in-ant-colony.ts - Building Rooms in an Ant
 * Colony
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A colony of n rooms forms a rooted tree: a room may only be built after its
 * parent. The number of valid building orders is the number of linear
 * extensions of that tree order. For a node u with subtree size s[u]:
 *
 *   s[u] = 1 + sum of s[c] over children c
 *   ways[u] = multinomial interleaving of the child sequences * product ways[c]
 *
 * The interleaving factor is the product over children of
 * C(placed + s[c], s[c]), where placed counts children already merged. The
 * answer is ways[root].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes show their id; labels grow to show subtree size and ways.
 *   - The node being solved is YELLOW (comparing).
 *   - Finished nodes are BLUE (visited); the root answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A chain has exactly one valid order; a star has (n-1)!.
 *   - Sizes and ways are computed in post-order, children before parents.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

/** Binomial coefficient with exact integer rounding. */
function comb(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    const kk = Math.min(k, n - k);
    let result = 1;
    for (let i = 1; i <= kk; i += 1) {
        result = (result * (n - kk + i)) / i;
    }
    return Math.round(result);
}

/**
 * The ant-colony room-counting generator.
 *
 * @param input `{ parent }`, where parent[i] is the parent of room i and
 *        parent[0] is -1.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { parent?: number[] } | null) ?? {};
    const parentArr =
        Array.isArray(task.parent) && task.parent.length > 0 ? task.parent : [-1, 0, 0, 1, 1, 2];
    const n = Math.min(parentArr.length, 12);
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap = new Map<string, string | null>();
    const children = new Map<string, string[]>();
    for (let i = 0; i < n; i += 1) {
        const p = i === 0 ? -1 : (parentArr[i] ?? -1);
        parentMap.set(String(i), p >= 0 && p < n ? String(p) : null);
        children.set(String(i), []);
    }
    for (let i = 1; i < n; i += 1) {
        const p = parentMap.get(String(i));
        if (p) children.get(p)?.push(String(i));
    }

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const root = ids.find((id) => parentMap.get(id) === null) ?? "0";

    const size = new Map<string, number>();
    const ways = new Map<string, number>();
    const done = new Set<string>();
    let step = 0;

    const buildEntities = (current: string, final = false): VisualEntity[] =>
        nodes.map((node) => {
            const id = node.id.replace(/^node-/, "");
            const state: EntityState =
                final && id === root
                    ? "sorted"
                    : id === current
                      ? "comparing"
                      : done.has(id)
                        ? "visited"
                        : "unvisited";
            const label = ways.has(id)
                ? `${id}:${ways.get(id)}`
                : size.has(id)
                  ? `${id} s=${size.get(id)}`
                  : id;
            return { ...node, label, state };
        });

    const frame = (current: string, line: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: buildEntities(current),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { n },
    });

    yield {
        stepNumber: step,
        entities: buildEntities(""),
        edges: edges.map((edge) => ({ ...edge })),
        description: `A colony of ${n} rooms rooted at ${root}: each room needs its parent first.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { n, root },
    };
    step += 1;

    const visiting = new Set<string>();
    const visit = function* (id: string): Generator<VisualFrame, void, unknown> {
        if (visiting.has(id)) return;
        visiting.add(id);
        for (const child of children.get(id) ?? []) {
            yield* visit(child);
        }

        let total = 1;
        for (const child of children.get(id) ?? []) {
            total += size.get(child) ?? 0;
        }
        size.set(id, total);
        yield frame(id, 1, `Room ${id}: subtree size s = ${total}.`);

        let interleavings = 1;
        let placed = 0;
        for (const child of children.get(id) ?? []) {
            const childSize = size.get(child) ?? 0;
            interleavings *= comb(placed + childSize, childSize);
            placed += childSize;
        }
        yield frame(id, 2, `Room ${id}: the child orders interleave in ${interleavings} ways.`);

        let totalWays = interleavings;
        for (const child of children.get(id) ?? []) {
            totalWays *= ways.get(child) ?? 1;
        }
        ways.set(id, totalWays);
        done.add(id);
        yield frame(
            id,
            3,
            `Room ${id}: ways = ${interleavings} interleavings times the child counts = ${totalWays}.`,
        );
    };

    yield* visit(root);

    const answer = ways.get(root) ?? 1;
    yield {
        stepNumber: step,
        entities: buildEntities("", true),
        edges: edges.map((edge) => ({ ...edge })),
        description: `Done: ${answer} valid building orders for the colony.`,
        codeLineNumber: 4,
        layout: "tree",
        meta: { n, root, answer },
    };
}

/** The ant-colony module, registered with the engine. */
const module: AlgorithmModule = {
    id: "number-of-ways-to-build-rooms-in-ant-colony",
    name: "Ways to Build Rooms in an Ant Colony",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { parent: [-1, 0, 0, 1, 1, 2] },
    visualType: "tree",
    run,
    pseudocode: [
        "post-order: compute every child before its parent",
        "size[u] <- 1 + sum of size[c] over children c",
        "ways[u] <- product over c of C(placed + size[c], size[c]), interleaving the child orders",
        "ways[u] <- ways[u] * product of ways[c]",
        "answer <- ways[root]",
    ],
    education: {
        intuition:
            "Each subtree has a set of valid internal orders. To combine two of them, interleave their sequences without changing either order, which is a binomial choice, and multiply by the number of orders on each side. Doing this bottom-up over the tree counts every global order exactly once.",
        invariants: [
            "size[u] is the number of rooms in the subtree of u.",
            "ways[u] counts valid orders of exactly the subtree of u, with u first.",
            "Every child's order stays intact inside an interleaving.",
        ],
        correctness:
            "A valid order of u's subtree starts with u and then interleaves the orders of its child subtrees. For fixed child orders there are exactly multinomial many interleavings, and the binomial product builds that multinomial incrementally. Multiplying by the child counts gives every combination of child orders, and distinct interleavings or child orders produce distinct global orders. Induction on the tree height proves ways[root] is the number of linear extensions.",
        complexityRationale:
            "Each node and edge is visited once in post-order. The binomial coefficients are computed with a short loop whose length is bounded by the subtree size, and the sizes telescope, so the total work is O(n). The size and ways maps hold one entry per node, giving O(n) space.",
        uses: [
            "Counting valid build or dependency orders",
            "Counting linear extensions of tree-shaped task graphs",
            "Combinatorial counting on trees",
        ],
        references: [
            "LeetCode problem 1916, Count Ways to Build Rooms in an Ant Colony",
            "Stanley, Enumerative Combinatorics, linear extensions and multinomials",
            "Cormen et al., Introduction to Algorithms, tree traversal and DP",
        ],
        workedExample:
            "For the tree 0 -> 1, 2 with 1 -> 3, 4 and 2 -> 5, subtree sizes are 6, 3, 2, 1, 1, 1. The root interleaves a size-3 order and a size-2 order in C(5,2) = 10 ways, node 1 contributes 2 orders, and node 2 contributes 1, for 20 total.",
    },
};

export default module;
