/**
 * dendrogram-layout.ts - Lay out a hierarchical clustering as a dendrogram.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dendrogram records the order in which clusters were merged and the height
 * at which each merge happened. Leaves sit on one line at height zero, and
 * every internal node sits at the height of its merge, horizontally centered
 * over its two children. The result is the familiar tree of U-shaped joins
 * used to display agglomerative clustering, taxonomy, and phylogenies.
 *
 * The input is a leaf list plus merges in creation order. Each merge names two
 * existing clusters and a height; internal nodes are named M1, M2, ... in the
 * order they are created. The layout keeps a position and a height for every
 * cluster, so placing a parent is just averaging its children and lifting it
 * to the merge height.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n leaves and n - 1 merges
 *   Space: O(n) for the cluster table and frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Leaves are GRAY (unvisited) until they join a merge.
 *   - The two children of the current merge are YELLOW (comparing).
 *   - The new parent is BLUE (active).
 *   - Finished clusters are GREEN (sorted); their edges are BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every parent height is at least the height of both children for a
 *     monotone dendrogram.
 *   - A parent's x coordinate is the midpoint of its children.
 *   - Leaves keep their input order along the horizontal axis.
 *   - The number of merges is one less than the number of clusters when a
 *     single root remains.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const DEFAULT_LEAVES = ["A", "B", "C", "D", "E", "F"];
const DEFAULT_MERGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["C", "D", 1.5],
    ["E", "F", 2],
    ["M1", "M2", 2.5],
    ["M4", "M3", 3.5],
];

const NODE_SIZE = 28;
const Y_UNIT = 60;

interface Entry {
    x: number;
    height: number;
    members: string[];
    leaf: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { leaves?: string[]; merges?: Array<[string, string, number]> } | null) ?? {};
    const providedLeaves = Array.isArray(task.leaves) ? task.leaves : DEFAULT_LEAVES;
    const leaves = [...new Set(providedLeaves.filter((item): item is string => typeof item === "string"))];
    if (leaves.length === 0) {
        leaves.push("A");
    }
    const rawMerges = Array.isArray(task.merges) ? task.merges : DEFAULT_MERGES;

    const entries = new Map<string, Entry>();
    const parentMap = new Map<string, string | null>();
    const ids: string[] = [];
    leaves.forEach((leaf, index) => {
        entries.set(leaf, { x: index, height: 0, members: [leaf], leaf: true });
        parentMap.set(leaf, null);
        ids.push(leaf);
    });

    const validMerges: Array<{ left: string; right: string; height: number }> = [];
    const known = new Set<string>(leaves);
    for (const merge of rawMerges) {
        if (!Array.isArray(merge) || merge.length < 3) {
            continue;
        }
        const [left, right, height] = merge;
        if (
            typeof left === "string" &&
            typeof right === "string" &&
            typeof height === "number" &&
            Number.isFinite(height) &&
            known.has(left) &&
            known.has(right) &&
            left !== right
        ) {
            validMerges.push({ left, right, height });
            known.add(`M${validMerges.length}`);
        }
    }
    const maxHeight = Math.max(1, ...validMerges.map((merge) => merge.height));

    const stateOf = new Map<string, EntityState>(leaves.map((leaf) => [leaf, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, ids).map((node) => {
            const entry = entries.get(node.label);
            return {
                ...node,
                x: entry?.x ?? 0,
                y: ((maxHeight - (entry?.height ?? 0)) * Y_UNIT),
                width: NODE_SIZE,
                height: NODE_SIZE,
                state: stateOf.get(node.label) ?? "unvisited",
                metadata: {
                    ...node.metadata,
                    members: (entry?.members ?? [node.label]).join(","),
                    height: entry?.height ?? 0,
                    leaf: entry?.leaf ?? false,
                },
            };
        }),
        edges: makeTreeEdges(parentMap, ids).map((edge) => ({
            ...edge,
            state: edgeState.get(edge.id) ?? "idle",
        })),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield snap(`Read ${leaves.length} leaf/leaves and ${validMerges.length} merge(s).`, 0, {
        leaves: leaves.length,
        merges: validMerges.length,
    });
    step += 1;

    yield snap(`Place the leaves at unit spacing with height 0: ${leaves.join(", ")}.`, 1, {
        order: leaves,
        maxHeight,
    });
    step += 1;

    let created = 0;
    const roots = (): string[] => ids.filter((id) => (parentMap.get(id) ?? null) === null);
    for (const merge of validMerges) {
        const leftEntry = entries.get(merge.left) as Entry;
        const rightEntry = entries.get(merge.right) as Entry;
        const id = `M${created + 1}`;
        created += 1;
        const height = merge.height;
        const monotone = height >= Math.max(leftEntry.height, rightEntry.height);

        stateOf.set(merge.left, "comparing");
        stateOf.set(merge.right, "comparing");
        yield snap(
            `Merge ${merge.left} (height ${leftEntry.height}) with ${merge.right} (height ${rightEntry.height}) at height ${height}.`,
            2,
            { left: merge.left, right: merge.right, height, monotone },
        );
        step += 1;

        const x = (leftEntry.x + rightEntry.x) / 2;
        const members = [...leftEntry.members, ...rightEntry.members];
        entries.set(id, { x, height, members, leaf: false });
        parentMap.set(id, null);
        ids.push(id);
        stateOf.set(id, "active");
        yield snap(`Place ${id} at x ${x.toFixed(2)} and height ${height}.`, 3, {
            node: id,
            x: Number(x.toFixed(3)),
            height,
            members: members.join(","),
        });
        step += 1;

        parentMap.set(merge.left, id);
        parentMap.set(merge.right, id);
        edgeState.set(`edge-${id}-${merge.left}`, "path");
        edgeState.set(`edge-${id}-${merge.right}`, "path");
        stateOf.set(merge.left, "sorted");
        stateOf.set(merge.right, "sorted");
        yield snap(`Link ${merge.left} and ${merge.right} under ${id}.`, 4, {
            node: id,
            children: `${merge.left},${merge.right}`,
        });
        step += 1;
    }

    const remaining = roots();
    for (const id of remaining) {
        stateOf.set(id, "sorted");
    }
    yield snap(
        remaining.length === 1
            ? `One root remains: ${remaining[0]} at height ${entries.get(remaining[0] as string)?.height ?? 0}.`
            : `${remaining.length} root(s) remain: ${remaining.join(", ")}.`,
        5,
        { roots: remaining },
    );
    step += 1;

    const rootId = remaining[0];
    const rootEntry = rootId === undefined ? undefined : entries.get(rootId);
    yield snap(
        `Leaf order ${leaves.join(" | ")} with root height ${rootEntry?.height ?? 0}.`,
        6,
        {
            order: leaves,
            rootHeight: rootEntry?.height ?? 0,
            clusters: entries.size,
        },
    );
}

const module: AlgorithmModule = {
    id: "dendrogram-layout",
    name: "Dendrogram Layout",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { leaves: DEFAULT_LEAVES, merges: DEFAULT_MERGES },
    visualType: "point",
    run,
    pseudocode: [
        "read the leaves and the ordered merge list",
        "place leaves at equal horizontal spacing with height 0",
        "take the next merge of two existing clusters at height h",
        "place the parent midway between the children at height h",
        "link each child to the parent",
        "repeat until one root remains",
        "report the leaf order and the root height",
    ],
    education: {
        intuition:
            "Agglomerative clustering builds a tree from the bottom up: the closest pair of clusters merges first, then the next closest, until everything is one cluster. A dendrogram draws that history directly. Horizontal position says which leaves are grouped together, and vertical position says how late the group formed. Reading the tree from the leaves upward is reading the clustering algorithm's decisions in reverse.",
        invariants: [
            "Every cluster occupies one contiguous block of leaves.",
            "A parent is centered over its children, so its block is the union of their blocks.",
            "In a monotone dendrogram the parent height is at least both child heights.",
            "Each merge reduces the number of roots by one.",
        ],
        correctness:
            "Each merge creates a new cluster whose member list is the union of two disjoint existing clusters, and links both as children. By induction every entry's member list is exactly the set of leaves below it and its x coordinate is the average of those leaves' positions. When the loop ends the entries with no parent are the roots; if exactly one remains it contains every leaf. The height stored at that root is the final merge height, which is what the drawing reports.",
        complexityRationale:
            "There is one merge per internal node and each merge does constant work: two map lookups, one average, one union, and two parent links. Building a frame copies O(n) entities, and the frames are O(n), so both time and space are linear in the number of leaves.",
        uses: [
            "Displaying agglomerative clustering results",
            "Drawing taxonomies and phylogenetic trees",
            "Explaining file-system and organization hierarchies",
            "Comparing clusterings by their merge heights",
        ],
        references: [
            "R. Sibson, SLINK: an optimally efficient algorithm for the single-link cluster method, Computer Journal 16 (1973)",
            "B. Everitt, S. Landau, M. Leese, and D. Stahl, Cluster Analysis, Wiley, 2011",
            "P. Legendre and L. Legendre, Numerical Ecology, Elsevier, 2012",
        ],
        workedExample:
            "With leaves A to F, merge A and B at height 1, C and D at 1.5, and E and F at 2. The next merge joins M1 = {A,B} with M2 = {C,D} at 2.5, giving M4 = {A,B,C,D}, and the last merge joins M4 with M3 = {E,F} at 3.5. The root sits above all six leaves, and the leaf order along the bottom is A B C D E F.",
    },
};

export default module;
