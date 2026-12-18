/**
 * total-cophenetic-index.ts - Total Cophenetic Index of a Rooted Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The cophenetic value of two leaves is the depth of their lowest common
 * ancestor. The total cophenetic index adds that value over every unordered
 * pair of leaves. It measures how "bushy" a tree is: pairs that split near the
 * root contribute little, pairs that split deep contribute a lot.
 *
 * A postorder pass computes, for every node, how many leaves lie below it. The
 * number of pairs whose lowest common ancestor is exactly v is the number of
 * pairs inside v minus the pairs already inside each child. Multiplying that
 * count by depth(v) and summing over all nodes counts every leaf pair once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one depth pass and one postorder pass
 *   Space: O(n) for adjacency, depths, and leaf counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Nodes whose contribution is final are GREEN (sorted).
 *   - The running index is reported in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A star with k leaves has index 0 because every pair meets at the root.
 *   - A caterpillar concentrates pairs deeper and scores higher.
 *   - Only branching nodes can add pairs; unary chains never do.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { breakParentCycles, makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
    H: "E",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** Binomial coefficient for small non-negative inputs. */
function choose2(n: number): number {
    return n < 2 ? 0 : (n * (n - 1)) / 2;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeTask | null) ?? {};
    const rawParent = task.parentMap ?? DEFAULT_PARENT;
    const ids = Array.isArray(task.ids) && task.ids.length > 0 ? task.ids.map(String) : DEFAULT_IDS;
    const idSet = new Set(ids);
    const parentMap = new Map<string, string | null>();
    for (const id of ids) {
        const parent = rawParent[id] ?? null;
        parentMap.set(id, parent !== null && idSet.has(parent) ? parent : null);
    }
    breakParentCycles(parentMap);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const children = new Map<string, string[]>();
    for (const id of ids) {
        children.set(id, []);
    }
    for (const [id, parent] of parentMap) {
        if (parent !== null) {
            children.get(parent)?.push(id);
        }
    }
    const root = ids.find((id) => parentMap.get(id) === null) ?? ids[0];
    if (root === undefined) {
        return;
    }

    const depth = new Map<string, number>();
    const stack: Array<{ id: string; d: number }> = [{ id: root, d: 0 }];
    while (stack.length > 0) {
        const item = stack.pop();
        if (item === undefined) continue;
        depth.set(item.id, item.d);
        for (const child of children.get(item.id) ?? []) {
            stack.push({ id: child, d: item.d + 1 });
        }
    }

    const postorder: string[] = [];
    const walk = (id: string): void => {
        for (const child of children.get(id) ?? []) {
            walk(child);
        }
        postorder.push(id);
    };
    walk(root);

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
            entities: nodes.map((n) => ({
                ...n,
                state: stateOf.get(n.label) ?? "unvisited",
                metadata: { ...n.metadata },
            })),
            edges: edges.map((e) => ({ ...e }) as VisualEdge),
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(`Root the tree at ${root} and compute depths.`, 0, {
        root,
        depths: Object.fromEntries([...depth.entries()].sort(([a], [b]) => a.localeCompare(b))),
    });
    yield emit(`Postorder is ${postorder.join(", ")}.`, 1, { postorder: [...postorder] });

    const leafCount = new Map<string, number>();
    let total = 0;
    for (const id of postorder) {
        stateOf.set(id, "comparing");
        const kids = children.get(id) ?? [];
        const below = kids.reduce((sum, child) => sum + (leafCount.get(child) ?? 0), 0);
        const count = kids.length === 0 ? 1 : below;
        leafCount.set(id, count);
        yield emit(`${id} has ${count} leaf/leaves below it.`, 2, {
            node: id,
            leaves: count,
        });

        const pairs =
            choose2(count) -
            kids.reduce((sum, child) => sum + choose2(leafCount.get(child) ?? 0), 0);
        yield emit(
            pairs === 0
                ? `${id} is the lowest common ancestor of no new pair.`
                : `${id} is the lowest common ancestor of ${pairs} new pair(s).`,
            3,
            { node: id, pairs },
        );

        const contribution = pairs * (depth.get(id) ?? 0);
        total += contribution;
        yield emit(
            `${id} adds ${depth.get(id) ?? 0} x ${pairs} = ${contribution}; total ${total}.`,
            4,
            {
                node: id,
                contribution,
                total,
            },
        );
        stateOf.set(id, "sorted");
    }

    yield emit(`Total cophenetic index is ${total}.`, 5, { index: total });
}

const module: AlgorithmModule = {
    id: "total-cophenetic-index",
    name: "Total Cophenetic Index",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and compute the depth of every node",
        "list the nodes in postorder",
        "count the leaves in each subtree",
        "count pairs whose lowest common ancestor is this node",
        "add depth times pair count to the index",
        "return the accumulated cophenetic index",
    ],
    education: {
        intuition:
            "For any two leaves, walk up until their paths meet. The depth of that meeting point is their cophenetic value. Summing it over all leaf pairs rewards trees whose leaves separate deep in the tree rather than at the root.",
        invariants: [
            "The leaf count of a node equals one plus the leaf counts of its children, or one at a leaf.",
            "Pairs assigned to a node have that node as their lowest common ancestor.",
            "Every leaf pair is assigned to exactly one node.",
        ],
        correctness:
            "A subtree with L leaves contains C(L,2) leaf pairs. Each child subtree already contains C(L_c,2) pairs, and those pairs have their lowest common ancestor inside that child. The difference counts exactly the pairs whose paths first meet at the node. Multiplying by the node depth and summing over all nodes therefore adds the lowest-common-ancestor depth once for every leaf pair, which is the definition of the total cophenetic index.",
        complexityRationale:
            "The depth pass and the postorder pass each visit every node and edge once, so the total work is O(n). The adjacency lists, depth table, and leaf counts each use O(n) space.",
        uses: [
            "Comparing the shape of phylogenetic trees",
            "Measuring tree imbalance in evolutionary studies",
            "Summarizing hierarchical clustering dendrograms",
        ],
        references: [
            "Mir, Rosello, and Rotger, 'A new balance index for phylogenetic trees', Mathematical Biosciences (2013)",
            "Sokal and Rohlf, 'The comparison of dendrograms by objective methods', Taxon (1962)",
        ],
        workedExample:
            "For A with children B and C, B with children D and E, C with leaves F and G, and E with child H, the leaves are D, F, G, H. The pairs D-H meet at B and F-G meet at C, both at depth 1, while the other four pairs meet at A at depth 0. The total cophenetic index is 2.",
    },
};

export default module;
