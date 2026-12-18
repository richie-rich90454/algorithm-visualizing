/**
 * robinson-foulds-distance.ts - Comparing Two Trees by Their Splits
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two trees on the same leaf set can be compared without aligning their
 * internal nodes. Removing an edge splits the leaves into two groups, and the
 * collection of these splits describes the tree up to suppressed degree-two
 * nodes. The Robinson-Foulds distance is the size of the symmetric difference
 * of the two split sets:
 *
 *     RF(A, B) = |S(A) \ S(B)| + |S(B) \ S(A)|.
 *
 * A split and its complement are the same split, so each is canonicalized to
 * the side with the smaller leaf bitmask.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per tree for the leaf masks plus O(k) set operations
 *   Space: O(n) for masks and O(k) for the split sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being examined is BLUE (active).
 *   - Its child vertex is YELLOW (comparing).
 *   - Shared splits at the end are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - RF(A, A) = 0 and RF(A, B) = RF(B, A).
 *   - Two fully resolved trees on L leaves differ by at most 2(L - 3).
 *   - The trivial single-leaf splits are common to both trees and cancel.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface RfInput {
    leafIds?: string[];
    treeA?: TreeSpec;
    treeB?: TreeSpec;
}

const DEFAULT_LEAF_IDS = ["A", "B", "C", "D"];
const DEFAULT_TREE_A: TreeSpec = {
    parentMap: { x: null, y: "x", z: "x", A: "y", B: "y", C: "z", D: "z" },
    ids: ["x", "y", "z", "A", "B", "C", "D"],
};
const DEFAULT_TREE_B: TreeSpec = {
    parentMap: { r: null, x: "r", y: "r", A: "x", C: "x", B: "y", D: "y" },
    ids: ["r", "x", "y", "A", "C", "B", "D"],
};

interface Prepared {
    parentMap: Map<string, string | null>;
    ids: string[];
    root: string;
    order: string[];
    children: Map<string, string[]>;
    mask: Map<string, number>;
}

function prepare(spec: TreeSpec, leafIndex: Map<string, number>): Prepared {
    const parentMap = new Map<string, string | null>(Object.entries(spec.parentMap));
    const ids = spec.ids;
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
    const seen = new Set<string>();
    const stack = [root];
    while (stack.length > 0) {
        const current = stack.pop() as string;
        if (seen.has(current)) {
            continue;
        }
        seen.add(current);
        order.push(current);
        for (const child of children.get(current) ?? []) {
            stack.push(child);
        }
    }
    const mask = new Map<string, number>();
    for (let i = order.length - 1; i >= 0; i -= 1) {
        const vertex = order[i] as string;
        let bits = leafIndex.has(vertex) ? 1 << (leafIndex.get(vertex) as number) : 0;
        for (const child of children.get(vertex) ?? []) {
            bits |= mask.get(child) ?? 0;
        }
        mask.set(vertex, bits);
    }
    return { parentMap, ids, root, order, children, mask };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RfInput | null) ?? {};
    const leafIds = task.leafIds ?? DEFAULT_LEAF_IDS;
    const treeA: TreeSpec = task.treeA ?? DEFAULT_TREE_A;
    const treeB: TreeSpec = task.treeB ?? DEFAULT_TREE_B;

    const leafIndex = new Map(leafIds.map((id, index) => [id, index]));
    const full = (1 << leafIds.length) - 1;
    const preparedA = prepare(treeA, leafIndex);
    const preparedB = prepare(treeB, leafIndex);

    let step = 0;
    const treeNodesA = makeTreeNodes(preparedA.parentMap, preparedA.ids);
    const treeEdgesA = makeTreeEdges(preparedA.parentMap, preparedA.ids);

    const snap = (
        entities: typeof treeNodesA,
        edgeList: typeof treeEdgesA,
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edgeList.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    yield snap(
        treeNodesA,
        treeEdgesA,
        `Compare two trees on the same ${leafIds.length} leaves: ${leafIds.join(", ")}.`,
        0,
        { leaves: [...leafIds] },
    );

    const collectSplits = function* (
        prepared: Prepared,
        label: string,
    ): Generator<VisualFrame, Set<string>, unknown> {
        const nodes = makeTreeNodes(prepared.parentMap, prepared.ids);
        const edges = makeTreeEdges(prepared.parentMap, prepared.ids);
        const nodeById = new Map(nodes.map((node) => [node.id, node]));
        const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
        const splits = new Set<string>();

        for (const vertex of prepared.order) {
            const parent = prepared.parentMap.get(vertex) ?? null;
            if (parent === null) {
                continue;
            }
            const mask = prepared.mask.get(vertex) ?? 0;
            const child = nodeById.get(`node-${vertex}`);
            if (child) {
                child.state = "comparing";
            }
            const edge = edgeById.get(`edge-${parent}-${vertex}`);
            if (edge) {
                edge.state = "active";
            }
            const side = leafIds.filter((_, index) => ((mask >> index) & 1) === 1);
            yield snap(
                nodes,
                edges,
                `${label}: the edge below ${vertex} carries leaves ${side.join(", ")}.`,
                1,
                {
                    tree: label,
                    child: vertex,
                    leaves: side,
                },
            );

            const canonical = Math.min(mask, full ^ mask);
            splits.add(String(canonical));
            yield snap(
                nodes,
                edges,
                `Canonical split ${canonical} = ${canonical.toString(2)} in binary.`,
                2,
                { tree: label, split: canonical },
            );
        }

        for (const node of nodes) {
            node.state = "sorted";
        }
        yield snap(nodes, edges, `${label} has ${splits.size} distinct splits.`, 3, {
            tree: label,
            splits: [...splits],
        });
        return splits;
    };

    const splitsA = yield* collectSplits(preparedA, "Tree A");
    const splitsB = yield* collectSplits(preparedB, "Tree B");

    const shared = [...splitsA].filter((key) => splitsB.has(key)).length;
    const onlyA = splitsA.size - shared;
    const onlyB = splitsB.size - shared;
    const rf = onlyA + onlyB;

    const nodesB = makeTreeNodes(preparedB.parentMap, preparedB.ids);
    const edgesB = makeTreeEdges(preparedB.parentMap, preparedB.ids);
    yield snap(
        nodesB,
        edgesB,
        `${splitsA.size} + ${splitsB.size} splits with ${shared} shared: ${onlyA} only in A, ${onlyB} only in B.`,
        4,
        { shared, onlyA, onlyB },
    );

    for (const node of nodesB) {
        node.state = "sorted";
    }
    yield snap(nodesB, edgesB, `The Robinson-Foulds distance is ${rf}.`, 5, {
        rf,
        shared,
        onlyA,
        onlyB,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each edge of a tree defines a bipartition of its leaves. The multiset of these splits is a fingerprint of the tree's branching, so comparing two trees reduces to comparing two sets. Count the splits that appear in one set but not the other and add the two directions.",
        invariants: [
            "A split and its complement encode the same bipartition.",
            "Every edge of a tree realizes exactly one split.",
            "Trivial splits with a single leaf on one side appear in every tree and cancel.",
        ],
        correctness:
            "For a tree, the map from edges to leaf bipartitions is injective, so the split set loses no information about the branching. The symmetric difference is zero exactly when the split sets agree, and it changes by two whenever one tree gains or loses an edge resolution. Summing the two one-sided differences therefore measures the disagreement in both trees fairly.",
        complexityRationale:
            "Leaf masks are built in one post-order pass per tree, and each of the k edges performs constant work plus set insertion. Set membership is constant expected time, so the comparison is linear in the tree sizes.",
        uses: [
            "Comparing inferred phylogenetic trees across methods",
            "Detecting convergence between tree-building heuristics",
            "Measuring how far a sampled tree is from a consensus",
            "Validating tree-editing operations in bioinformatics pipelines",
        ],
        references: [
            "D. F. Robinson and L. R. Foulds, Comparison of phylogenetic trees, Math. Biosci. 53 (1981)",
            "J. Felsenstein, Inferring Phylogenies, 2004",
            "C. Semple and M. Steel, Phylogenetics, 2003",
        ],
        workedExample:
            "On four leaves, tree A resolves AB and CD while tree B resolves AC and BD. The trivial single-leaf splits are common and cancel, leaving AB and CD from A versus AC and BD from B, so the symmetric difference is four splits and the distance is 2.",
    },
    id: "robinson-foulds-distance",
    name: "Robinson-Foulds Distance",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        leafIds: DEFAULT_LEAF_IDS,
        treeA: DEFAULT_TREE_A,
        treeB: DEFAULT_TREE_B,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root both trees on the same set of leaves",
        "for each edge, collect the leaves in the child subtree",
        "canonicalize each split to its smaller side",
        "store the canonical splits of each tree in a set",
        "distance <- |SA - SB| + |SB - SA|",
        "return the Robinson-Foulds distance",
    ],
};

export default module;
