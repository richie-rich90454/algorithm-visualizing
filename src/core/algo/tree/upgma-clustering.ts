/**
 * upgma-clustering.ts – UPGMA (Unweighted Pair Group Method with Arithmetic Mean)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * UPGMA builds a rooted dendrogram from a pairwise distance matrix by
 * agglomerative clustering. At every step it merges the two closest clusters
 * and places the new internal node at half their distance. The distance from
 * the merged cluster to every other cluster is the size-weighted average of
 * the two originals, which is exactly the average distance over all cross
 * pairs of members.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) – n merges, each scanning an O(n^2) matrix
 *   Space: O(n^2) – the working distance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The closest pair is YELLOW (comparing).
 *   - Merged clusters become part of the tree (path).
 *   - The newly created internal node is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Merge heights are nondecreasing, so the result is ultrametric.
 *   - On an ultrametric input the dendrogram reproduces every distance.
 *   - Ties are broken lexicographically by cluster id, so runs are deterministic.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

const DEFAULT_TAXA = ["A", "B", "C", "D", "E"];

const DEFAULT_MATRIX = [
    [0, 4, 8, 8, 10],
    [4, 0, 8, 8, 10],
    [8, 8, 0, 4, 10],
    [8, 8, 4, 0, 10],
    [10, 10, 10, 10, 0],
];

function round(value: number): number {
    return Math.round(value * 10000) / 10000;
}

interface Cluster {
    id: string;
    members: string[];
    height: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { taxa?: string[]; matrix?: number[][] } | null) ?? {};
    const taxa = task.taxa ?? DEFAULT_TAXA;
    const matrix = task.matrix ?? DEFAULT_MATRIX;

    const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const distances = new Map<string, number>();
    const get = (a: string, b: string): number =>
        a === b ? 0 : (distances.get(key(a, b)) ?? Number.POSITIVE_INFINITY);
    const set = (a: string, b: string, value: number): void => {
        if (a !== b) distances.set(key(a, b), value);
    };
    for (let i = 0; i < taxa.length; i += 1) {
        for (let j = i + 1; j < taxa.length; j += 1) {
            set(taxa[i] as string, taxa[j] as string, matrix[i]?.[j] ?? 0);
        }
    }

    let clusters: Cluster[] = taxa.map((taxon) => ({ id: taxon, members: [taxon], height: 0 }));
    const parentMap = new Map<string, string | null>(taxa.map((taxon) => [taxon, null]));
    const heights = new Map<string, number>(taxa.map((taxon) => [taxon, 0]));
    const nodeIds: string[] = [...taxa];
    const stateOf = new Map<string, EntityState>();
    let counter = 0;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const nodes = makeTreeNodes(parentMap, nodeIds).map((node) => ({
            ...node,
            state: stateOf.get(node.id) ?? "unvisited",
        }));
        const edges = makeTreeEdges(parentMap, nodeIds).map((edge) => {
            const child = edge.targetId.replace("node-", "");
            const parent = edge.sourceId.replace("node-", "");
            const length = (heights.get(parent) ?? 0) - (heights.get(child) ?? 0);
            return { ...edge, label: String(round(length)) };
        });
        return {
            stepNumber: step++,
            entities: nodes,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta,
        };
    };

    yield snap("Start with every taxon as a cluster and the distance matrix.", 0, {
        taxa: taxa.length,
        clusters: clusters.length,
    });

    if (taxa.length < 2) {
        yield snap("Fewer than two taxa – the dendrogram is already complete.", 6, {
            clusters: clusters.length,
        });
        return;
    }

    while (clusters.length > 1) {
        yield snap(`${clusters.length} clusters remain, so another merge is needed.`, 1, {
            clusters: clusters.length,
        });

        let bestI = 0;
        let bestJ = 1;
        let bestD = Number.POSITIVE_INFINITY;
        let bestKey = "";
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const a = clusters[i] as Cluster;
                const b = clusters[j] as Cluster;
                const d = get(a.id, b.id);
                const pairKey = [a.id, b.id].sort().join("|");
                if (d < bestD - 1e-12 || (Math.abs(d - bestD) <= 1e-12 && pairKey < bestKey)) {
                    bestD = d;
                    bestI = i;
                    bestJ = j;
                    bestKey = pairKey;
                }
            }
        }

        const first = clusters[bestI] as Cluster;
        const second = clusters[bestJ] as Cluster;
        stateOf.set(`node-${first.id}`, "comparing");
        stateOf.set(`node-${second.id}`, "comparing");
        yield snap(`Closest pair is ${first.id} and ${second.id} at distance ${round(bestD)}.`, 2, {
            pair: `${first.id},${second.id}`,
            distance: round(bestD),
        });

        const height = bestD / 2;
        yield snap(`Merge height is half the distance: ${round(bestD)} / 2 = ${round(height)}.`, 3, {
            height: round(height),
        });

        const merged: Cluster = {
            id: `u${counter}`,
            members: [...first.members, ...second.members],
            height,
        };
        counter += 1;
        parentMap.set(first.id, merged.id);
        parentMap.set(second.id, merged.id);
        parentMap.set(merged.id, null);
        heights.set(merged.id, height);
        nodeIds.push(merged.id);
        stateOf.set(`node-${first.id}`, "path");
        stateOf.set(`node-${second.id}`, "path");
        stateOf.set(`node-${merged.id}`, "sorted");
        yield snap(
            `Attach ${first.id} and ${second.id} under new node ${merged.id} (${merged.members.length} members).`,
            4,
            { node: merged.id, members: merged.members.length },
        );

        for (const other of clusters) {
            if (other.id === first.id || other.id === second.id) continue;
            const weighted =
                (first.members.length * get(first.id, other.id) +
                    second.members.length * get(second.id, other.id)) /
                (first.members.length + second.members.length);
            set(merged.id, other.id, weighted);
        }
        const updated = clusters.filter((c) => c.id !== first.id && c.id !== second.id);
        updated.push(merged);
        clusters = updated;
        yield snap(
            `Recompute distances to ${merged.id} as size-weighted averages; ${clusters.length} cluster(s) left.`,
            5,
            { clusters: clusters.length },
        );
    }

    for (const id of nodeIds) {
        stateOf.set(`node-${id}`, "path");
    }
    const root = clusters[0]?.id ?? "";
    yield snap(`Done – the UPGMA dendrogram is rooted at ${root} with height ${round(heights.get(root) ?? 0)}.`, 6, {
        root,
        height: round(heights.get(root) ?? 0),
        taxa: taxa.length,
    });
}

const module: AlgorithmModule = {
    id: "upgma-clustering",
    name: "UPGMA Clustering",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { taxa: DEFAULT_TAXA, matrix: DEFAULT_MATRIX },
    visualType: "tree",
    run,
    pseudocode: [
        "start with every taxon as a cluster and the distance matrix",
        "while more than one cluster remains",
        "find the closest pair of clusters",
        "merge them at height half their distance",
        "attach the merged cluster to the dendrogram",
        "update distances to other clusters by size-weighted average",
        "done: the dendrogram is the UPGMA tree",
    ],
    education: {
        intuition:
            "UPGMA is greedy hierarchical clustering. The nearest two clusters are joined first, placed at half their distance, and then treated as one cluster whose distance to everything else is the average over all member pairs. Repeating this builds a rooted tree bottom-up, with the height of each join recording when clusters came together.",
        invariants: [
            "Every active cluster is either a single taxon or an internal node of the dendrogram.",
            "The distance between two active clusters equals the average original distance over their cross pairs.",
            "Merge heights never decrease, because the closest distance can only grow as clusters combine.",
        ],
        correctness:
            "The update formula is exactly the definition of average linkage: the mean of the original distances between members of the merged cluster and members of any other cluster is the size-weighted mean of the two previous means. Therefore each stored distance is the true average over cross pairs, and choosing the minimum implements the UPGMA rule. Because heights are half of a nondecreasing sequence of minima, the resulting tree is ultrametric, and on an ultrametric input every pair merges at exactly its input distance.",
        complexityRationale:
            "There are n − 1 merges. Each merge scans all O(n^2) cluster pairs, updates O(n) distances, and the matrix holds O(n^2) entries, giving O(n^3) time and O(n^2) space.",
        uses: [
            "Hierarchical clustering of gene expression or survey data",
            "Building phenetic trees from morphological distance matrices",
            "Grouping documents or species when a rooted dendrogram is wanted",
            "Producing an initial tree for more expensive phylogenetic methods",
        ],
        references: [
            "R. R. Sokal and C. D. Michener, A statistical method for evaluating systematic relationships, University of Kansas Science Bulletin 38 (1958)",
            "P. H. A. Sneath and R. R. Sokal, Numerical Taxonomy, Freeman (1973)",
            "J. Felsenstein, Inferring Phylogenies, Chapter 11, Sinauer (2004)",
        ],
        workedExample:
            "With taxa A, B, C and distances A–B = 4, A–C = 8, B–C = 8, the closest pair is A, B, merged at height 2. The new cluster has distance (8 + 8) / 2 = 8 to C, so C joins at height 4. The final dendrogram has A and B at 2 and C at 4, matching the matrix exactly because it is ultrametric.",
    },
};

export default module;
