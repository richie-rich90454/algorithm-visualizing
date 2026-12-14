/**
 * tree-distance-k-packing.ts – Maximum Distance-k Packing on a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A distance-k packing is a set of vertices whose pairwise distance is
 * strictly greater than k. On a tree the maximum such set is found by a
 * bottom-up dynamic program. For a processed subtree the only information a
 * parent needs is how far its nearest selected vertex is, capped at k + 1
 * ("none within reach"). Each child merge combines two distance states, adding
 * their counts and rejecting the pair when the two nearest selected vertices
 * would be within distance k.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k^2)
 *   Space: O(n * k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - The child being merged is BLUE (active).
 *   - A rejected distance pair flashes RED (swapped).
 *   - Finished subtrees are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - For k = 1 this is the maximum independent set of the tree.
 *   - For k = 0 every vertex can be selected.
 *   - The packing is the distance-dual of a k-dominating set.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeInput {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface Task {
    tree?: TreeInput;
    k?: number;
}

const DEFAULT_TREE: TreeInput = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "C", H: "D" },
    ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
};

const DEFAULT_K = 2;
const MAX_NODES = 18;
const MAX_FRAMES = 700;

function cleanTree(value: unknown): TreeInput {
    const spec = (value as TreeInput | null) ?? null;
    if (!spec || !Array.isArray(spec.ids)) return DEFAULT_TREE;
    const ids = spec.ids.filter((id) => typeof id === "string" && id.length > 0);
    if (ids.length === 0) return DEFAULT_TREE;
    const parentMap: Record<string, string | null> = {};
    for (const id of ids) {
        const parent = spec.parentMap?.[id] ?? null;
        parentMap[id] = parent && ids.includes(parent) ? parent : null;
    }
    return { ids, parentMap };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const tree = cleanTree(task.tree);
    const rawK = typeof task.k === "number" && Number.isFinite(task.k) ? Math.trunc(task.k) : DEFAULT_K;
    const k = Math.max(0, Math.min(rawK, tree.ids.length));
    const NONE = k + 1;

    const children = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    for (const id of tree.ids) {
        const parent = tree.parentMap[id];
        if (parent) children.get(parent)?.push(id);
    }
    const root = tree.ids.find((id) => !tree.parentMap[id]) ?? tree.ids[0];

    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const child of children.get(id) ?? []) visit(child);
        order.push(id);
    };
    visit(root);
    for (const id of tree.ids) visit(id);

    const nodes = makeTreeNodes(new Map(Object.entries(tree.parentMap)), tree.ids);
    const edges = makeTreeEdges(new Map(Object.entries(tree.parentMap)), tree.ids);
    const processed = new Set<string>();
    let step = 0;

    const stateOf = (label: string, current: string | null, child: string | null): EntityState => {
        if (label === child) return "active";
        if (label === current) return "comparing";
        if (processed.has(label)) return "sorted";
        return "unvisited";
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        current: string | null,
        child: string | null,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({
            ...node,
            metadata: { ...node.metadata },
            state: stateOf(node.label, current, child),
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    const showTable = (table: number[]): string[] =>
        table.map((value, distance) => (value < 0 ? "" : `${distance}:${value}`)).filter((s) => s.length > 0);

    yield snap(
        `Root the tree at ${root} and prepare a distance table for k = ${k}.`,
        0,
        root,
        null,
        { root, k },
    );

    if (tree.ids.length > MAX_NODES) {
        yield snap(`Input has ${tree.ids.length} nodes; the exact DP is capped at ${MAX_NODES}.`, 7, null, null, {
            best: 0,
        });
        return;
    }

    yield snap(`Post-order is [${order.join(", ")}].`, 1, root, null, { order });

    const tables = new Map<string, number[]>();

    for (const v of order) {
        let table = new Array<number>(NONE + 1).fill(-1);
        table[0] = 1;
        table[NONE] = 0;
        yield snap(
            `At ${v}: select ${v} (distance 0, count 1) or select nothing (distance ${NONE}, count 0).`,
            2,
            v,
            null,
            { node: v, states: showTable(table) },
        );

        for (const u of children.get(v) ?? []) {
            const childTable = tables.get(u) ?? [];
            yield snap(
                `Merge child ${u}: child states [${showTable(childTable).join(", ")}], parent states [${showTable(table).join(", ")}].`,
                3,
                v,
                u,
                { node: v, child: u, parentStates: showTable(table), childStates: showTable(childTable) },
            );

            const next = new Array<number>(NONE + 1).fill(-1);
            let pairShown = false;
            let rejectShown = false;
            for (let dv = 0; dv <= NONE; dv += 1) {
                if (table[dv] < 0) continue;
                for (let du = 0; du <= NONE; du += 1) {
                    if (childTable[du] < 0) continue;
                    const viaChild = Math.min(NONE, du + 1);
                    const tooClose = dv <= k && du <= k && dv + viaChild <= k;
                    if (!pairShown) {
                        pairShown = true;
                        yield snap(
                            `Consider parent state ${dv} (count ${table[dv]}) with child state ${du} (count ${childTable[du]}).`,
                            4,
                            v,
                            u,
                            { node: v, child: u, pair: `${dv}+${du}` },
                        );
                    }
                    if (tooClose) {
                        if (!rejectShown) {
                            rejectShown = true;
                            yield snap(
                                `Reject ${dv} and ${du}: nearest selected vertices are ${dv + viaChild} apart, not more than ${k}.`,
                                5,
                                v,
                                u,
                                { node: v, child: u, pair: `${dv}+${du}`, distance: dv + viaChild },
                            );
                        }
                        continue;
                    }
                    const nd = Math.min(dv, viaChild);
                    next[nd] = Math.max(next[nd], table[dv] + childTable[du]);
                }
            }
            table = next;
            yield snap(
                `Best counts after ${u}: [${showTable(table).join(", ")}].`,
                6,
                v,
                u,
                { node: v, child: u, states: showTable(table) },
            );
        }
        tables.set(v, table);
        processed.add(v);
    }

    const rootTable = tables.get(root) ?? [];
    const best = Math.max(...rootTable.filter((value) => value >= 0));
    yield snap(`Done: the maximum ${k}-packing has ${best} vertex/vertices.`, 7, root, null, { best, k });

}

const module: AlgorithmModule = {
    id: "tree-distance-k-packing",
    name: "Tree Distance-k Packing",
    category: "tree",
    complexity: { time: "O(n · k²)", space: "O(n · k)" },
    defaultInput: { tree: DEFAULT_TREE, k: DEFAULT_K },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and prepare distance states 0 to k+1",
        "process the nodes in post-order",
        "at v, select v (distance 0) or nothing (distance k+1)",
        "merge one child u at a time",
        "for every pair of states, add the two counts",
        "reject the pair if the nearest selected vertices are within k",
        "keep the best count for the resulting nearest distance",
        "done: the best state at the root is the maximum k-packing",
    ],
    education: {
        intuition:
            "When a subtree is merged into its parent, the only thing that matters is how close its nearest selected vertex is. Anything farther than k cannot be too close to a future selection, so the state is capped at k + 1. Merging two states is valid exactly when the two nearest selected vertices are more than k apart; otherwise some pair in the combined set is too close.",
        invariants: [
            "Every finite state records the nearest selected distance and the best count for it.",
            "All selected vertices inside a processed subtree are pairwise more than k apart.",
            "A state capped at k + 1 stands for any distance larger than k.",
            "Counts never decrease when a valid pair is merged.",
        ],
        correctness:
            "For any packing in the subtree of v, its intersection with the processed part has a nearest selected distance and a count represented by one state. Conversely, every transition combines packings that are internally valid and whose cross pairs are checked by the distance rule, so the result is valid. Since the nearest distance is sufficient to test every future cross pair, discarding more distant information loses nothing. Induction over the post-order shows that each final state holds the maximum count for its distance, and the maximum over the root states is the global optimum.",
        complexityRationale:
            "Each child merge pairs at most k + 2 parent states with at most k + 2 child states, so one merge costs O(k^2). Every edge is merged once, giving O(n k^2) time. One table of length k + 2 per node gives O(n k) space.",
        uses: [
            "Placing non-interfering facilities on a tree network",
            "Selecting spaced checkpoints or sensors along a tree",
            "Teaching distance-constrained tree dynamic programming",
        ],
        references: [
            "Garey and Johnson, Computers and Intractability (distance constraints)",
            "Hochbaum and Maass, Approximation schemes for covering and packing problems (1985)",
            "Alber, Fellows, and Niedermeier, Treedepth and treewidth (2004)",
        ],
        workedExample:
            "On the rooted tree A with children B and C, where B has D and E and C has F and G, take k = 2. Selecting D and E is illegal because they are two apart, but D, F and A are pairwise farther than two. The DP keeps, for each subtree, the best count at each nearest distance and rejects D with E at the merge.",
    },
};

export default module;
