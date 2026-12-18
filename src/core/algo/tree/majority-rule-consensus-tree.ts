/**
 * majority-rule-consensus-tree.ts – Combine several trees into one consensus.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A clade is the set of leaves below some node. Each input tree contributes its
 * non-trivial clades (size at least two, and not the whole leaf set). The
 * majority-rule consensus keeps exactly the clades that appear in more than
 * half of the trees. Majority clades of a family of trees are pairwise
 * compatible, so they form a laminar family and can be nested into a tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m n log n) – clade extraction for m trees with n leaves
 *   Space: O(m n)       – every clade stored once per tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Leaves are GRAY (idle) until the consensus is complete.
 *   - The clade currently being counted or attached is YELLOW (comparing).
 *   - Accepted clades turn ORANGE (active).
 *   - The finished consensus is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeShape {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface ConsensusInput {
    trees?: TreeShape[];
}

const DEFAULT_TREES: TreeShape[] = [
    {
        parentMap: { A: "X", B: "X", C: "Y", D: "Z", E: "Z", X: "R", Y: "R", Z: "Y" },
        ids: ["A", "B", "C", "D", "E", "R", "X", "Y", "Z"],
    },
    {
        parentMap: { A: "X", B: "X", C: "W", D: "W", E: "R", X: "R", W: "R" },
        ids: ["A", "B", "C", "D", "E", "R", "X", "W"],
    },
    {
        parentMap: { A: "X", B: "X", C: "Y", D: "W", E: "W", X: "R", Y: "R", W: "Y" },
        ids: ["A", "B", "C", "D", "E", "R", "X", "Y", "W"],
    },
];

/** Extract every non-trivial clade of one rooted tree as sorted leaf keys. */
function cladesOf(tree: TreeShape): string[] {
    const ids = tree.ids.map(String);
    const present = new Set(ids);
    const children = new Map<string, string[]>();
    for (const id of ids) children.set(id, []);
    const childSet = new Set<string>();
    for (const id of ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent !== null && present.has(parent)) {
            children.get(parent)?.push(id);
            childSet.add(id);
        }
    }
    const roots = ids.filter((id) => !childSet.has(id));
    const out = new Set<string>();
    const allLeaves: string[] = [];
    const seen = new Set<string>();

    const visit = (id: string): string[] => {
        if (seen.has(id)) return [];
        seen.add(id);
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            return [id];
        }
        const leaves: string[] = [];
        for (const kid of kids) leaves.push(...visit(kid));
        const sorted = [...leaves].sort();
        if (sorted.length >= 2) out.add(sorted.join(","));
        return sorted;
    };
    for (const root of roots) allLeaves.push(...visit(root));

    out.delete([...allLeaves].sort().join(","));
    return [...out].sort();
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConsensusInput | null) ?? {};
    const trees = Array.isArray(task.trees) && task.trees.length > 0 ? task.trees : DEFAULT_TREES;

    const leafSet = new Set<string>();
    for (const tree of trees) {
        const parents = new Set(
            Object.values(tree.parentMap ?? {}).filter((p): p is string => p !== null),
        );
        for (const id of tree.ids ?? []) {
            if (!parents.has(id)) leafSet.add(id);
        }
    }
    const leaves = [...leafSet].sort();
    const order: string[] = [...leaves, "R"];
    const parent = new Map<string, string | null>([["R", null]]);
    const cladeSets = new Map<string, Set<string>>();
    const state = new Map<string, EntityState>();
    for (const leaf of leaves) {
        parent.set(leaf, "R");
        state.set(leaf, "idle");
    }
    state.set("R", "idle");
    let step = 0;

    const nodes = (): VisualEntity[] =>
        order.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: id,
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parent.get(id) ?? "root" },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of order) {
            const p = parent.get(id);
            if (p !== null && p !== undefined) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (trees.length === 0 || leaves.length === 0) {
        yield emit("No trees to compare, so the consensus is empty.", 0, { trees: 0, leaves: 0 });
        return;
    }

    // Frame 0: the inputs.
    yield emit(`Consensus of ${trees.length} trees over ${leaves.join(", ")}.`, 0, {
        trees: trees.length,
        leaves: leaves.length,
    });
    step += 1;

    // Count clades once per tree.
    const counts = new Map<string, number>();
    for (let index = 0; index < trees.length; index += 1) {
        const clades = cladesOf(trees[index] ?? { parentMap: {}, ids: [] });
        for (const clade of clades) counts.set(clade, (counts.get(clade) ?? 0) + 1);
        const shown = clades.length === 0 ? "none" : clades.join(" | ");
        yield emit(`Tree ${index + 1} contributes clades: ${shown}.`, 1, {
            tree: index + 1,
            clades,
        });
        step += 1;
    }

    const countEntries = [...counts.entries()].sort(
        (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]),
    );
    yield emit(
        `Clade counts: ${countEntries.map(([clade, count]) => `${clade}=${count}`).join(", ")}.`,
        2,
        { counts: countEntries.map(([clade, count]) => `${clade}:${count}`) },
    );
    step += 1;

    const majority = countEntries
        .filter(([, count]) => count * 2 > trees.length)
        .map(([clade]) => clade)
        .sort();
    yield emit(
        majority.length === 0
            ? `No clade appears in more than half of ${trees.length} trees.`
            : `Majority clades (> ${trees.length / 2}): ${majority.join(" | ")}.`,
        3,
        { majority },
    );
    step += 1;

    const sorted = [...majority].sort(
        (a, b) => a.split(",").length - b.split(",").length || a.localeCompare(b),
    );
    yield emit(`Sorted majority clades smallest first: ${sorted.join(" | ") || "none"}.`, 4, {
        sorted,
    });
    step += 1;

    yield emit(`Start from a star: root R is joined to all ${leaves.length} leaves.`, 5, {
        star: true,
        leaves: leaves.length,
    });
    step += 1;

    // Start from a star, then nest each accepted clade.
    let created = 0;
    for (const clade of sorted) {
        created += 1;
        const id = `K${created}`;
        order.push(id);
        parent.set(id, "R");
        cladeSets.set(id, new Set(clade.split(",")));
        state.set(id, "comparing");

        // Re-nest every node under its smallest strictly containing clade.
        const containers = [...cladeSets.entries()];
        const assign = (nodeId: string, set: Set<string> | null): void => {
            let best: string | null = null;
            let bestSize = Number.POSITIVE_INFINITY;
            for (const [candidate, candidateSet] of containers) {
                const contains =
                    set === null ? true : [...set].every((leaf) => candidateSet.has(leaf));
                const strictlyBigger = set === null || candidateSet.size > set.size;
                if (contains && strictlyBigger && candidateSet.size < bestSize) {
                    best = candidate;
                    bestSize = candidateSet.size;
                }
            }
            parent.set(nodeId, best ?? "R");
        };
        for (const leaf of leaves) assign(leaf, new Set([leaf]));
        for (const [nodeId, set] of cladeSets) assign(nodeId, set);

        yield emit(`Attach clade {${clade}} under its smallest containing clade.`, 6, {
            clade,
            created,
            parentOfClade: parent.get(id) ?? "R",
        });
        step += 1;
        state.set(id, "active");
    }

    if (sorted.length === 0) {
        yield emit("No majority clades to attach, so the consensus stays a star.", 6, {
            created: 0,
        });
        step += 1;
    }

    for (const id of order) {
        state.set(id, "sorted");
    }
    yield emit(
        `Consensus tree complete with ${created} internal clade${created === 1 ? "" : "s"}.`,
        7,
        { majority, internalClades: created, leaves },
    );
}

const module: AlgorithmModule = {
    id: "majority-rule-consensus-tree",
    name: "Majority-Rule Consensus Tree",
    category: "tree",
    complexity: { time: "O(m n log n)", space: "O(m n)" },
    defaultInput: { trees: DEFAULT_TREES },
    visualType: "tree",
    run,
    pseudocode: [
        "root every input tree at its shared root",
        "compute the leaf set below each node as its clade",
        "count how many trees contain each clade",
        "keep clades that appear in more than half the trees",
        "sort the kept clades from smallest to largest",
        "start from a root joining all leaves",
        "attach each kept clade under its smallest container",
        "return the consensus tree",
    ],
    education: {
        intuition:
            "When several trees disagree, the safest summary keeps only the groupings that most of them support. Every internal node stands for a clade, so counting clades across trees gives a direct vote. Clades with more than half the votes cannot contradict each other, so they can simply be nested to form one tree.",
        invariants: [
            "Every counted clade is a subset of the leaf set and appears at most once per tree.",
            "A clade is kept exactly when its count is strictly greater than half the number of trees.",
            "Any two kept clades are nested or disjoint, so the result is a valid tree.",
        ],
        correctness:
            "Majority clades are pairwise compatible: if two clades were crossing, each appearing in more than half of the trees, some tree would have to contain both, which a tree cannot. Compatibility makes the family laminar, and nesting each clade under its smallest strict container reproduces exactly that family. Therefore the consensus displays precisely the clades supported by a majority.",
        complexityRationale:
            "Each tree has O(n) nodes, and extracting and sorting its clades costs O(n log n), so m trees cost O(m n log n). Storing every clade once per tree takes O(m n) space, and nesting is a small polynomial on top.",
        uses: [
            "Summarizing a posterior sample of phylogenetic trees",
            "Bootstrapping support values in tree inference",
            "Merging independently inferred taxonomies",
        ],
        references: [
            "Margush and McMorris, Consensus n-trees, Bulletin of Mathematical Biology 43 (1981)",
            "Bryant, The Splits in the Neighborhood of a Tree, Annals of Combinatorics 8 (2004)",
            "Felsenstein, Inferring Phylogenies, Sinauer Associates, Chapter 30",
        ],
        workedExample:
            "With three trees over A to E, suppose the clade {A,B} appears in all three and {C,D,E} in two. Both are majority clades and are disjoint, so the consensus is a root with two children: {A,B} and {C,D,E}. A clade {C,D} seen in only one tree is dropped.",
    },
};

export default module;
