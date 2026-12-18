/**
 * greedy-consensus-tree.ts - Greedy Consensus Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The greedy consensus ranks every clade seen in a collection of trees by how
 * many trees contain it, then adds clades one at a time, keeping a clade only
 * if it is compatible with everything already accepted. Two clades are
 * compatible when they are disjoint or one contains the other. Because high
 * frequency clades are considered first, the result keeps the most popular
 * groupings, which usually resolves more of the tree than the strict rule.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(c^2 * n) - each clade is tested against the accepted set
 *   Space: O(c * n) for the clade keys and counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate under test is YELLOW (comparing).
 *   - Accepted clades are GREEN (sorted).
 *   - Rejected clades stay GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The accepted clades are pairwise compatible, so they form a tree.
 *   - A clade found in every tree is accepted, since it is tested first.
 *   - Rejected clades conflict with something more frequent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";

interface ConsensusInput {
    leaves?: string[];
    trees?: string[][][];
}

const DEFAULT_LEAVES = ["A", "B", "C", "D", "E"];
const DEFAULT_TREES: string[][][] = [
    [
        ["A", "B"],
        ["A", "B", "C"],
        ["D", "E"],
    ],
    [
        ["A", "B"],
        ["A", "B", "D"],
        ["C", "E"],
    ],
    [
        ["A", "B"],
        ["A", "B", "E"],
        ["C", "D"],
    ],
];

const keyOf = (clade: string[]): string => [...new Set(clade)].sort().join(",");
const sizeOf = (key: string): number => key.split(",").length;
const contains = (outer: string, inner: string): boolean => {
    const big = new Set(outer.split(","));
    return inner.split(",").every((leaf) => big.has(leaf));
};
const disjoint = (a: string, b: string): boolean => {
    const small = new Set(a.split(","));
    return !b.split(",").some((leaf) => small.has(leaf));
};
const compatible = (a: string, b: string): boolean =>
    disjoint(a, b) || contains(a, b) || contains(b, a);
const byPriority =
    (counts: Map<string, number>) =>
    (a: string, b: string): number =>
        (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || sizeOf(b) - sizeOf(a) || a.localeCompare(b);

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
        if (!Array.isArray(tree)) {
            continue;
        }
        for (const clade of tree) {
            if (!Array.isArray(clade)) {
                continue;
            }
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

    const counts = new Map<string, number>();
    for (const tree of trees) {
        const seen = new Set<string>();
        for (const clade of tree) {
            if (!Array.isArray(clade)) {
                continue;
            }
            const key = keyOf(clade.filter((l) => typeof l === "string" && leafSet.has(l)));
            const size = sizeOf(key);
            if (size >= 2 && size <= leaves.length - 1 && !seen.has(key)) {
                seen.add(key);
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
        }
    }

    const candidates = [...counts.keys()].sort(byPriority(counts));
    const accepted: string[] = [full];
    for (const key of candidates) {
        if (accepted.every((other) => compatible(other, key))) {
            accepted.push(key);
        }
    }

    const cladeKeys = [...accepted].sort((a, b) => sizeOf(a) - sizeOf(b) || a.localeCompare(b));
    const parentOf = new Map<string, string | null>();
    parentOf.set(full, null);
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

    const acceptedSet = new Set(accepted);
    const ids = [...new Set([...leaves, ...cladeKeys])];
    const labelOf = (id: string): string => (id.includes(",") ? id.split(",").join("") : id);
    const stateOf = new Map<string, EntityState>();
    for (const id of ids) {
        stateOf.set(id, acceptedSet.has(id) ? "sorted" : "unvisited");
    }

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        active: string | null = null,
    ): VisualFrame => {
        const entities = ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: labelOf(id),
            value: id,
            state: id === active ? ("comparing" as EntityState) : (stateOf.get(id) ?? "unvisited"),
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

    const priority = byPriority(counts);
    const countList = [...counts.entries()].sort((a, b) => priority(a[0], b[0]));
    yield emit(
        `Clade frequencies: ${countList.map(([key, count]) => `${key}=${count}`).join(", ") || "none"}.`,
        1,
        { clades: counts.size },
    );
    yield emit(`Try clades in priority order: ${candidates.join(" | ") || "none"}.`, 2, {
        candidates: candidates.length,
    });

    const chosen: string[] = [full];
    for (const key of candidates) {
        const ok = chosen.every((other) => compatible(other, key));
        yield emit(
            `Test ${key} against the ${chosen.length} accepted clade(s): ${ok ? "compatible" : "conflict"}.`,
            3,
            { candidate: key, frequency: counts.get(key) ?? 0, compatible: ok },
            key,
        );
        if (ok) {
            chosen.push(key);
            yield emit(
                `Accept ${key}; it is disjoint from or nested with every accepted clade.`,
                4,
                {
                    candidate: key,
                    accepted: chosen.length,
                },
            );
        } else {
            yield emit(`Reject ${key}; it overlaps an accepted clade without nesting.`, 4, {
                candidate: key,
                accepted: chosen.length,
            });
        }
    }

    const finalKeys = [...chosen].sort((a, b) => sizeOf(a) - sizeOf(b) || a.localeCompare(b));
    if (finalKeys.length <= 1) {
        yield emit("Only the root is accepted: the greedy consensus is a star.", 5, {
            parent: full,
        });
    }
    for (const key of finalKeys) {
        if (key === full) {
            continue;
        }
        yield emit(`Nest ${key} inside ${parentOf.get(key) ?? full}.`, 5, {
            clade: key,
            parent: parentOf.get(key) ?? full,
        });
    }

    const acceptedList = finalKeys.filter((key) => key !== full);
    yield emit(
        `The greedy consensus has ${acceptedList.length} resolved clade(s): ${acceptedList.join(" | ") || "none"}.`,
        6,
        { accepted: acceptedList },
    );
}

const module: AlgorithmModule = {
    id: "greedy-consensus-tree",
    name: "Greedy Consensus Tree",
    category: "tree",
    complexity: { time: "O(c^2 * n)", space: "O(c * n)" },
    defaultInput: { leaves: DEFAULT_LEAVES, trees: DEFAULT_TREES },
    visualType: "tree",
    run,
    pseudocode: [
        "read the input trees and their clades",
        "count how many trees contain each nontrivial clade",
        "sort clades by count, then by size, then by name",
        "test a clade for compatibility with every accepted clade",
        "accept it if it is disjoint from or nested with all of them",
        "nest the accepted clades from large to small",
        "output the greedy consensus tree",
    ],
    education: {
        intuition:
            "Strict consensus throws away any grouping that even one tree disputes, which can leave a nearly unresolved bush. The greedy rule is more willing to commit: it trusts the most frequently seen groupings first and adds each one if it does not contradict what is already there. The compatibility test is exactly the condition that a set of clades can coexist in one tree, so the result is always a valid tree.",
        invariants: [
            "The accepted clades are pairwise compatible.",
            "Clades are considered in non-increasing frequency.",
            "Every accepted clade was compatible with all earlier accepted clades.",
        ],
        correctness:
            "Compatibility is defined so that a family of clades is laminar, and a laminar family of subsets of the leaves is exactly the clade set of some rooted tree. The algorithm maintains laminarity as an invariant: it starts with the root, which is compatible with everything, and adds a clade only after checking compatibility against every member. Hence the output is a tree. The priority order also guarantees that a clade present in all trees is examined before any clade that could conflict with it, so universally agreed groups always survive.",
        complexityRationale:
            "There are at most c distinct clades. Each compatibility test compares two clade keys of at most n leaves, and each candidate is tested against at most c accepted clades, giving O(c^2 * n). The keys and counts need O(c * n) storage.",
        uses: [
            "Condensing bootstrap or posterior tree samples",
            "Producing a more resolved summary than strict consensus",
            "Comparing consensus rules in phylogenetics teaching",
        ],
        references: [
            "D. Bryant, A classification of consensus methods for phylogenetics, in Bioconsensus, DIMACS Series 61, 2003",
            "P. J. Lockhart, M. A. Steel, M. D. Hendy and D. Penny, Recovering evolutionary trees under a more realistic model of sequence evolution, Molecular Biology and Evolution 11 (1994)",
            "J. Felsenstein, Inferring Phylogenies, Sinauer, 2004",
        ],
        workedExample:
            "Three trees contribute AB three times and ABC, ABD, ABE, CD, CE, DE once each. AB is accepted first. ABC is compatible with AB because it contains it. ABD conflicts with ABC, so it is rejected, and so is ABE. CD is disjoint from AB but overlaps ABC at C, so it is rejected, and CE fails the same way. DE is disjoint from both accepted clades and is accepted. The result has AB, ABC, and DE.",
    },
};

export default module;
