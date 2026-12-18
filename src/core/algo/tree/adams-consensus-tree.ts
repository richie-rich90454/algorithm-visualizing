/**
 * adams-consensus-tree.ts - Adams consensus of rooted trees.
 *
 * The Adams consensus keeps every nesting shared by the input trees. It works
 * top down: for a block of taxa, each tree partitions the block by the children
 * of the lowest node that contains it, and the consensus takes the common
 * refinement of those partitions. Each resulting block is processed the same
 * way until it is a single taxon.
 *
 *   Time:  O(k n^2)
 *   Space: O(k n)
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type TreeInput = { parentMap?: Record<string, string | null>; ids?: string[] };
type Task = { trees?: TreeInput[] };

interface RootedTree {
    parentMap: Map<string, string | null>;
    ids: string[];
    children: Map<string, string[]>;
    cluster: Map<string, Set<string>>;
    postorder: string[];
    leaves: Set<string>;
}

const DEFAULT_TREES: TreeInput[] = [
    {
        parentMap: {
            r: null,
            nABCD: "r",
            nEF: "r",
            nABC: "nABCD",
            D: "nABCD",
            nAB: "nABC",
            C: "nABC",
            A: "nAB",
            B: "nAB",
            E: "nEF",
            F: "nEF",
        },
        ids: ["r", "nABCD", "nEF", "nABC", "D", "nAB", "C", "A", "B", "E", "F"],
    },
    {
        parentMap: {
            r: null,
            nABCD: "r",
            nEF: "r",
            A: "nABCD",
            nBCD: "nABCD",
            B: "nBCD",
            nCD: "nBCD",
            C: "nCD",
            D: "nCD",
            E: "nEF",
            F: "nEF",
        },
        ids: ["r", "nABCD", "nEF", "A", "nBCD", "B", "nCD", "C", "D", "E", "F"],
    },
];

function readTree(spec: TreeInput): RootedTree {
    const ids = spec.ids ?? Object.keys(spec.parentMap ?? {});
    const known = new Set(ids);
    const raw = spec.parentMap ?? {};
    const parentMap = new Map<string, string | null>();
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = raw[id] ?? null;
        const safe = parent !== null && known.has(parent) ? parent : null;
        parentMap.set(id, safe);
        if (safe !== null) children.get(safe)?.push(id);
    }
    const leaves = new Set(ids.filter((id) => (children.get(id) ?? []).length === 0));
    const cluster = new Map<string, Set<string>>();
    const postorder: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) return;
        seen.add(id);
        const kids = children.get(id) ?? [];
        for (const child of kids) visit(child);
        const set = new Set<string>();
        if (kids.length === 0) set.add(id);
        else for (const child of kids) for (const leaf of cluster.get(child) ?? []) set.add(leaf);
        cluster.set(id, set);
        postorder.push(id);
    };
    for (const id of ids) visit(id);
    return { parentMap, ids, children, cluster, postorder, leaves };
}

function lowestCommonAncestor(tree: RootedTree, block: Set<string>): string {
    for (const id of tree.postorder) {
        const cluster = tree.cluster.get(id);
        if (cluster === undefined) continue;
        let count = 0;
        for (const leaf of block) if (cluster.has(leaf)) count += 1;
        if (count === block.size) return id;
    }
    return tree.ids[0] ?? "";
}

function sortedBlock(block: Set<string>): string[] {
    return [...block].sort();
}

function blockKey(block: Set<string>): string {
    return sortedBlock(block).join(",");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const specs = Array.isArray(task.trees) && task.trees.length > 0 ? task.trees : DEFAULT_TREES;
    const trees = specs.map(readTree);
    const first = trees[0] as RootedTree;
    const leafSet = first.leaves;
    const sameLeaves = trees.every(
        (tree) =>
            tree.leaves.size === leafSet.size &&
            [...leafSet].every((leaf) => tree.leaves.has(leaf)),
    );

    let step = 0;
    const snapshot = (
        tree: RootedTree,
        highlight: Set<string>,
        hot: string | null,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const nodes = makeTreeNodes(tree.parentMap, tree.ids);
        const edges = makeTreeEdges(tree.parentMap, tree.ids);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => {
                const id = node.id.replace("node-", "");
                const state: EntityState =
                    id === hot ? "comparing" : highlight.has(id) ? "active" : "unvisited";
                return { ...node, state };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { leaves: [...leafSet].sort().join(","), treeCount: trees.length, ...extra },
        };
        step += 1;
        return frame;
    };

    yield snapshot(
        first,
        new Set(),
        null,
        `Adams consensus of ${trees.length} tree(s) on ${leafSet.size} leaf/leaves.`,
        0,
        {
            sameLeaves,
        },
    );

    if (!sameLeaves) {
        yield snapshot(
            first,
            new Set(),
            null,
            "Done: the input trees do not share one leaf set.",
            8,
        );
        return;
    }

    const blocks: Array<Set<string>> = [new Set(leafSet)];
    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    const idOf = new Map<string, string>();
    const blockById = new Map<string, Set<string>>();
    const usedIds = new Set<string>(leafSet);
    let counter = 0;
    const idFor = (block: Set<string>): string => {
        const key = blockKey(block);
        const existing = idOf.get(key);
        if (existing !== undefined) return existing;
        let id: string;
        if (block.size === 1) {
            id = [...block][0] as string;
        } else {
            do {
                id = `I${counter}`;
                counter += 1;
            } while (usedIds.has(id));
            usedIds.add(id);
        }
        idOf.set(key, id);
        blockById.set(id, new Set(block));
        ids.push(id);
        return id;
    };
    const rootId = idFor(blocks[0] as Set<string>);
    parentMap.set(rootId, null);

    yield snapshot(first, new Set(leafSet), null, "Push the root block containing every leaf.", 1, {
        block: [...leafSet].sort(),
    });

    while (blocks.length > 0) {
        const block = blocks.pop() as Set<string>;
        const blockId = idFor(block);
        yield snapshot(
            first,
            block,
            lowestCommonAncestor(first, block),
            `Pop block {${sortedBlock(block).join(", ")}}.`,
            2,
            {
                block: sortedBlock(block),
            },
        );

        if (block.size === 1) {
            yield snapshot(
                first,
                block,
                [...block][0] ?? null,
                "A one-taxon block becomes a leaf.",
                3,
                {
                    block: sortedBlock(block),
                    leaf: [...block][0] ?? "",
                },
            );
            continue;
        }

        const partitions: Array<Map<string, number>> = [];
        for (const tree of trees) {
            const ancestor = lowestCommonAncestor(tree, block);
            const part = new Map<string, number>();
            const kids = tree.children.get(ancestor) ?? [];
            kids.forEach((child, childIndex) => {
                for (const leaf of block) {
                    if (tree.cluster.get(child)?.has(leaf)) part.set(leaf, childIndex);
                }
            });
            partitions.push(part);
            yield snapshot(
                tree,
                block,
                ancestor,
                `In ${ancestor}, block {${sortedBlock(block).join(", ")}} spans ${new Set(part.values()).size} child branch(es).`,
                4,
                {
                    block: sortedBlock(block),
                    ancestor,
                    branches: new Set(part.values()).size,
                },
            );
        }

        const groups = new Map<string, Set<string>>();
        for (const leaf of block) {
            const vector = partitions.map((part) => part.get(leaf) ?? -1).join("|");
            const group = groups.get(vector) ?? new Set<string>();
            group.add(leaf);
            groups.set(vector, group);
        }

        yield snapshot(
            first,
            block,
            null,
            `Partition {${sortedBlock(block).join(", ")}} into ${groups.size} common block(s).`,
            5,
            {
                block: sortedBlock(block),
                groups: [...groups.values()]
                    .map(sortedBlock)
                    .map((group) => group.join(""))
                    .join(" "),
            },
        );

        if (groups.size <= 1) {
            // No refinement possible: keep the block as one node instead of re-pushing it forever.
            continue;
        }
        const groupBlocks = [...groups.values()].sort((left, right) => {
            const leftKey = sortedBlock(left)[0] ?? "";
            const rightKey = sortedBlock(right)[0] ?? "";
            return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
        });
        for (const group of groupBlocks) {
            const groupId = idFor(group);
            parentMap.set(groupId, blockId);
            yield snapshot(
                first,
                group,
                null,
                `Make {${sortedBlock(group).join(", ")}} a child of {${sortedBlock(block).join(", ")}}.`,
                6,
                {
                    block: sortedBlock(block),
                    child: sortedBlock(group),
                },
            );
        }

        for (const group of groupBlocks) blocks.push(group);
        yield snapshot(
            first,
            block,
            null,
            `Push ${groupBlocks.length} child block(s) for further splitting.`,
            7,
            {
                block: sortedBlock(block),
                pushed: groupBlocks.length,
            },
        );
    }

    const consensusNodes = makeTreeNodes(parentMap, ids);
    const consensusEdges = makeTreeEdges(parentMap, ids);
    yield {
        stepNumber: step,
        entities: consensusNodes.map((node) => ({ ...node, state: "sorted" as EntityState })),
        edges: consensusEdges.map((edge) => ({ ...edge, state: "path" as EntityState })),
        description: `Done: the Adams consensus has ${ids.length} node(s), rooted at ${rootId}.`,
        codeLineNumber: 8,
        layout: "tree",
        meta: {
            leaves: [...leafSet].sort().join(","),
            treeCount: trees.length,
            clusters: ids.map((id) =>
                sortedBlock(blockById.get(id) ?? new Set<string>()).join(","),
            ),
            root: rootId,
        },
    };
}

const module: AlgorithmModule = {
    id: "adams-consensus-tree",
    name: "Adams Consensus Tree",
    category: "tree",
    complexity: { time: "O(k n^2)", space: "O(k n)" },
    defaultInput: { trees: DEFAULT_TREES },
    visualType: "tree",
    run,
    pseudocode: [
        "collect the leaf set and clusters of every input tree",
        "push the root block containing every leaf",
        "while the stack is not empty, pop a block B",
        "if B has one taxon, make it a leaf and continue",
        "for each tree, find the lowest node whose cluster contains B",
        "partition B by the children of that node",
        "intersect: group taxa with the same child vector",
        "make a node for B with one child per group and push the groups",
        "done: return the root of the consensus tree",
    ],
    education: {
        intuition:
            "Adams consensus does not count how often a group appears. It asks how the trees agree to split each set of taxa: at the lowest node holding the set, each tree cuts it by that node's children, and the consensus keeps two taxa together only when every tree keeps them under the same child.",
        invariants: [
            "Every block on the stack is a subset of its parent block.",
            "Two taxa share a block exactly when all input trees put them under the same child of the lowest common ancestor of the parent block.",
            "Every common nesting of the input trees is preserved by the consensus.",
        ],
        correctness:
            "For a block B, each tree partitions B by the children of the lowest node containing B, so the common refinement groups exactly the taxa that no tree separates. Every block is a proper subset of its parent because at least two children meet B, so the process terminates at singletons and builds a valid tree. The nesting argument shows that if A is grouped more tightly than B in every input tree, it is also grouped more tightly in the consensus, and a cluster present in every input tree is recovered as a consensus cluster.",
        complexityRationale:
            "There are at most n-1 internal blocks. For each block, every tree is scanned in postorder to find the lowest common ancestor and then walked to label the block's taxa, costing O(k n). Grouping the taxa by their label vectors costs O(k |B|). The total is O(k n^2) time and O(k n) space for the trees plus the stack.",
        uses: [
            "Summarizing conflicting phylogenetic trees while keeping shared structure",
            "Diagnosing which taxa move between otherwise stable groups",
            "Teaching the difference between clade-counting and nesting consensus",
        ],
        references: [
            "Adams, Consensus techniques and the comparison of taxonomic trees, Systematic Zoology, 1972",
            "Bryant, A classification of consensus methods for phylogenetics, DIMACS Series, 2003",
            "Jansson, Li, and Sung, On finding the Adams consensus tree, STACS, 2015",
        ],
        workedExample:
            "For ((((A,B),C),D),(E,F)) and ((A,(B,(C,D))),(E,F)), the block ABCD is split as ABC|D in the first tree and A|BCD in the second. The common refinement is A|BC|D, so BC appears in the Adams tree even though no input tree has the cluster BC.",
    },
};

export default module;
