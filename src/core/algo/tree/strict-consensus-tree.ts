/**
 * strict-consensus-tree.ts - Strict Consensus Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A clade is a group of leaves that hangs together on one branch of a tree.
 * Given several equally good trees, the strict consensus keeps only the
 * clades that every one of them contains, so it never asserts a grouping that
 * some input tree contradicts. The shared clades are nested from large to
 * small to rebuild a single tree. When the trees disagree the consensus
 * collapses the disputed branches into a polytomy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t * c * n) - normalize each clade and intersect t trees
 *   Space: O(c * n) for the stored clade sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Clades of the tree being read are YELLOW (comparing).
 *   - Shared clades are GREEN (sorted).
 *   - Discarded clades stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every clade in the consensus appears in every input tree.
 *   - A clade absent from one tree never survives.
 *   - The consensus is a coarsening: it resolves no grouping the inputs lack.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface ConsensusInput {
    leaves?: string[];
    trees?: string[][][];
}

const DEFAULT_LEAVES = ["A", "B", "C", "D", "E"];
const DEFAULT_TREES: string[][][] = [
    [["A", "B"], ["A", "B", "C"], ["D", "E"]],
    [["A", "B"], ["A", "B", "D"], ["C", "E"]],
    [["A", "B"], ["A", "B", "E"], ["C", "D"]],
];

const keyOf = (clade: string[]): string => [...new Set(clade)].sort().join(",");
const sizeOf = (key: string): number => key.split(",").length;
const contains = (outer: string, inner: string): boolean => {
    const big = new Set(outer.split(","));
    return inner.split(",").every((leaf) => big.has(leaf));
};
const shorter = (a: string, b: string): number =>
    sizeOf(a) - sizeOf(b) || a.localeCompare(b);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConsensusInput | null) ?? {};
    const trees = Array.isArray(task.trees) && task.trees.length > 0 ? task.trees : DEFAULT_TREES;
    const leafSet = new Set<string>();
    if (Array.isArray(task.leaves)) {
        for (const leaf of task.leaves) {
            if (typeof leaf === "string") {
                leafSet.add(leaf);
            }
        }
    }
    for (const tree of trees) {
        for (const clade of tree) {
            for (const leaf of clade) {
                if (typeof leaf === "string") {
                    leafSet.add(leaf);
                }
            }
        }
    }
    if (leafSet.size === 0) {
        for (const leaf of DEFAULT_LEAVES) {
            leafSet.add(leaf);
        }
    }
    const leaves = [...leafSet].sort();
    const full = keyOf(leaves);

    const normalize = (clade: string[]): string | null => {
        if (!Array.isArray(clade)) {
            return null;
        }
        const clean = clade.filter((l) => typeof l === "string" && leafSet.has(l));
        const key = keyOf(clean);
        const size = sizeOf(key);
        return size >= 2 && size <= leaves.length - 1 ? key : null;
    };

    const cladeOfTree = trees.map((tree) => {
        const set = new Set<string>();
        for (const clade of tree) {
            const key = normalize(clade);
            if (key !== null) {
                set.add(key);
            }
        }
        return set;
    });

    let shared = new Set<string>();
    if (cladeOfTree.length > 0) {
        shared = new Set(cladeOfTree[0]);
        for (const set of cladeOfTree.slice(1)) {
            for (const key of [...shared]) {
                if (!set.has(key)) {
                    shared.delete(key);
                }
            }
        }
    }
    const sortedShared = [...shared].sort(shorter);

    const nodeKeys = new Set<string>([full, ...sortedShared]);
    const parentOf = new Map<string, string | null>();
    parentOf.set(full, null);
    const cladeKeys = [...nodeKeys].sort(shorter);
    for (const key of cladeKeys) {
        if (key === full) {
            continue;
        }
        const parent =
            cladeKeys.find(
                (other) => other !== key && sizeOf(other) > sizeOf(key) && contains(other, key),
            ) ?? full;
        parentOf.set(key, parent);
    }
    for (const leaf of leaves) {
        if (leaf === full) {
            continue;
        }
        const parent = cladeKeys.find((key) => key !== leaf && contains(key, leaf)) ?? full;
        parentOf.set(leaf, parent);
    }

    const ids = [...new Set([...leaves, ...cladeKeys])];
    const labelOf = (id: string): string =>
        id.includes(",") ? id.split(",").join("") : id;
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, shared.has(id) ? "sorted" : id === full ? "sorted" : "unvisited");
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        active: Set<string> = new Set(),
    ): VisualFrame => {
        const entities = ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: labelOf(id),
            value: id,
            state: active.has(id) ? ("comparing" as EntityState) : (stateOf.get(id) ?? "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentOf.get(id) === null ? "root" : `node-${parentOf.get(id)}` },
        }));
        const edges: VisualEdge[] = [];
        for (const id of ids) {
            const parent = parentOf.get(id);
            if (parent) {
                edges.push({
                    id: `edge-${parent}-${id}`,
                    sourceId: `node-${parent}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(`Read ${leaves.length} leaves and ${trees.length} tree(s).`, 0, {
        leaves: leaves.length,
        trees: trees.length,
    });

    let running: Set<string> | null = null;
    for (let index = 0; index < cladeOfTree.length; index += 1) {
        const set = cladeOfTree[index] as Set<string>;
        const list = [...set].sort(shorter);
        yield emit(
            `Tree ${index + 1} contains ${list.length} nontrivial clade(s): ${list.join(" | ") || "none"}.`,
            1,
            { tree: index + 1, clades: list.length },
            new Set(list),
        );
        if (running === null) {
            running = new Set(list);
        } else {
            for (const key of [...running]) {
                if (!set.has(key)) {
                    running.delete(key);
                }
            }
        }
        const current = running;
        yield emit(
            `After tree ${index + 1} the running intersection is ${[...current].sort(shorter).join(" | ") || "empty"}.`,
            2,
            { tree: index + 1, shared: current.size },
            new Set(current),
        );
    }
    if (cladeOfTree.length === 0) {
        yield emit("There are no input trees, so nothing is shared.", 2, { shared: 0 });
    }

    yield emit(
        `Keep only clades present in every tree: ${sortedShared.join(" | ") || "none"}.`,
        3,
        { shared: sortedShared.length },
        shared,
    );
    yield emit(`Sort the shared clades from smallest to largest: ${sortedShared.join(" | ") || "none"}.`, 4, {
        shared: sortedShared.length,
    });

    if (sortedShared.length === 0) {
        yield emit("No shared clades remain: the consensus is a star around the root.", 5, {
            parent: full,
        });
    }
    for (const key of sortedShared) {
        yield emit(`Nest ${key} inside ${parentOf.get(key) ?? full}.`, 5, {
            clade: key,
            parent: parentOf.get(key) ?? full,
        });
    }

    yield emit(
        `The strict consensus has ${sortedShared.length} resolved clade(s) besides the root.`,
        6,
        { shared: sortedShared.length, root: full },
    );
}

const module: AlgorithmModule = {
    id: "strict-consensus-tree",
    name: "Strict Consensus Tree",
    category: "tree",
    complexity: { time: "O(t * c * n)", space: "O(c * n)" },
    defaultInput: { leaves: DEFAULT_LEAVES, trees: DEFAULT_TREES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the leaf set and the clades of each input tree",
        "collect the nontrivial clades of each tree as sets",
        "intersect the clade collections tree by tree",
        "keep a clade only if every tree contains it",
        "sort the shared clades from smallest to largest",
        "attach each clade to the smallest shared clade that strictly contains it",
        "output the strict consensus tree",
    ],
    education: {
        intuition:
            "When several trees fit the data equally well, a consensus summarizes what they agree on. The strict rule is the conservative one: a group of leaves is kept only if every single tree has it. Disagreement therefore turns into a soft polytomy instead of an arbitrary choice, which makes the result an honest picture of the resolved part of the data.",
        invariants: [
            "Every clade in the output belongs to all input trees.",
            "The intersection can only shrink as more trees are processed.",
            "Each clade is nested inside the smallest shared clade that contains it.",
        ],
        correctness:
            "The running intersection is exactly the set of clades common to the trees seen so far, by induction: it starts as the first tree's set and removes any clade missing from the next tree. At the end it equals the intersection over all trees. Nesting each shared clade in the smallest shared superset produces a hierarchy because containment is a partial order, and every shared clade is placed under a strictly larger one, so the result is a valid tree whose clades are precisely the shared ones.",
        complexityRationale:
            "Each clade is normalized by hashing its at most n leaves, and each of the t trees is intersected against the running set, whose size is bounded by the total number of clades c. The stored sets together hold O(c * n) leaf references.",
        uses: [
            "Summarizing a set of equally parsimonious trees",
            "Reporting agreement across bootstrap replicates",
            "Condensing a posterior sample of phylogenetic trees",
        ],
        references: [
            "P. H. A. Sneath and R. R. Sokal, Numerical Taxonomy, W. H. Freeman, 1973",
            "M. J. Sanderson, Weak monotonicity in consensus trees, Systematic Biology 52 (2003)",
            "D. Bryant, A classification of consensus methods for phylogenetics, in Bioconsensus, DIMACS Series 61, 2003",
        ],
        workedExample:
            "Three trees on A-E contain AB, ABC, DE; AB, ABD, CE; and AB, ABE, CD. The only clade common to all three is AB. The strict consensus therefore has the root with children AB, C, D, and E, and no other resolved grouping.",
    },
};

export default module;
