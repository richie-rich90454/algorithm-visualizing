/**
 * tree-subtree-count.ts - Counting Connected Subgraphs of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A connected subgraph of a tree is determined by its vertex set, so counting
 * subtrees means counting connected vertex subsets. Root the tree and let
 * f[v] be the number of connected subtrees of T_v that contain v. Such a
 * subtree either stops at v or extends into any subset of its children, and a
 * child c contributes either nothing or one of its f[c] rooted subtrees, so
 *
 *     f[v] = product over children c of (1 + f[c]).
 *
 * Every connected subtree has a unique highest vertex, hence the total is the
 * sum of f[v] over all v.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one post-order pass
 *   Space: O(n) for the children lists and the f table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being combined is YELLOW (comparing).
 *   - Finished vertices are GREEN (sorted).
 *   - The running total appears in the metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path on n vertices has n(n + 1) / 2 connected subgraphs.
 *   - A star with L leaves has L + 2^L connected subgraphs.
 *   - The count never exceeds 2^n - 1, the number of nonempty subsets.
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
    const visited = new Set<string>();
    const stack: string[] = [root];
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (visited.has(current)) {
            continue;
        }
        visited.add(current);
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

    yield snap(`Root the tree at ${root} and prepare a post-order walk.`, 0, { root });
    yield snap(`Visit vertices bottom-up, starting with the leaves.`, 1, { root });

    const rooted = new Map<string, number>();
    let total = 0;
    for (const vertex of order) {
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        let count = 1;
        yield snap(`Initialize f[${vertex}] = 1.`, 2, { vertex, f: count });

        const factors: string[] = [];
        for (const child of children.get(vertex) ?? []) {
            const childCount = rooted.get(child) ?? 0;
            factors.push(`(1 + ${childCount})`);
            count *= 1 + childCount;
        }
        rooted.set(vertex, count);
        yield snap(
            factors.length === 0
                ? `${vertex} is a leaf, so f[${vertex}] = 1.`
                : `f[${vertex}] = ${factors.join(" * ")} = ${count}.`,
            3,
            { vertex, f: count },
        );

        total += count;
        if (node) {
            node.state = "sorted";
        }
        yield snap(`Add f[${vertex}] to the total: ${total}.`, 4, { vertex, total });
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done: the tree has ${total} connected subgraphs.`, 5, { total });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A connected subtree that contains v is built independently in each child branch: either skip that branch or attach any connected subtree rooted at the child. Multiplying those choices gives f[v], and summing over all possible highest vertices counts each connected subgraph once.",
        invariants: [
            "f[v] counts connected subtrees of T_v that contain v.",
            "Every connected subtree has exactly one vertex closest to the root.",
            "Each child branch is independent of the others once v is included.",
        ],
        correctness:
            "The recurrence enumerates each rooted subtree exactly once by its intersection with every child branch. Because a connected vertex set has a unique topmost vertex, the sum over v partitions all connected subgraphs into disjoint classes, so no subtree is missed or double counted.",
        complexityRationale:
            "Each vertex is processed once and each edge is examined once inside its parent's product, so the work is linear. The table f and the children lists hold O(n) entries.",
        uses: [
            "Counting connected components to test connectivity statistics",
            "Analyzing the number of possible query subtrees in a tree database",
            "Teaching the rooted-subtree product recurrence",
            "Cross-checking random tree generators against subset enumeration",
        ],
        references: [
            "M. Bona, A Walk Through Combinatorics, 4th ed., 2016",
            "R. P. Stanley, Enumerative Combinatorics, Vol. 1, 2011",
            "D. E. Knuth, The Art of Computer Programming, Vol. 1, on tree recurrences",
        ],
        workedExample:
            "On the path A-B-C rooted at A, the leaf C has f = 1, B has f = 1 + 1 = 2, and A has f = 1 + 2 = 3. The total is 1 + 2 + 3 = 6, which matches the six connected subsets: A, B, C, AB, BC, and ABC.",
    },
    id: "tree-subtree-count",
    name: "Tree Subtree Count",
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
        "for v in post-order:",
        "f[v] <- 1",
        "for c in children[v]: f[v] <- f[v] * (1 + f[c])",
        "total <- total + f[v]",
        "return total",
    ],
};

export default module;
