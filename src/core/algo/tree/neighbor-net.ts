/**
 * neighbor-net.ts – Neighbor-Net Agglomeration Ordering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neighbor-Net turns a distance matrix into a circular ordering of the taxa,
 * from which a splits network can be drawn. It is an agglomerative method in
 * the spirit of neighbor joining, but it also maintains an ordering inside
 * every cluster. Repeatedly the pair of clusters with the smallest
 * neighbor-joining criterion
 *
 *   Q(i, j) = (m − 2)·d(i, j) − Σ_k d(i, k) − Σ_k d(j, k)
 *
 * is merged. The merged ordering is one cluster's ordering followed by the
 * reverse of the other's, which keeps nearby taxa adjacent on the final
 * circle. Distances are updated with the neighbor-joining formula
 *
 *   d(ij, k) = (d(i, k) + d(j, k) − d(i, j)) / 2.
 *
 * When three clusters remain their orderings are concatenated. This teaching
 * implementation shows the agglomeration and the ordering; it does not draw
 * the final splits network.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for n taxa
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two clusters being compared are YELLOW (comparing).
 *   - The merged cluster is PURPLE (pivot).
 *   - Finished merge nodes are GREEN (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every merge reduces the cluster count by one.
 *   - The final ordering is a permutation of all taxa.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface Cluster {
    key: string;
    order: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { taxa?: string[]; distances?: number[][] } | null) ?? {};
    const taxa = task.taxa ?? ["A", "B", "C", "D", "E"];
    const matrix = task.distances ?? [
        [0, 5, 9, 9, 8],
        [5, 0, 10, 10, 9],
        [9, 10, 0, 6, 8],
        [9, 10, 6, 0, 8],
        [8, 9, 8, 8, 0],
    ];
    const n = taxa.length;

    const distance = new Map<string, number>();
    const pairKey = (a: string, b: string): string =>
        a < b ? `${a}|${b}` : `${b}|${a}`;
    const getDistance = (a: string, b: string): number =>
        a === b ? 0 : (distance.get(pairKey(a, b)) ?? 0);
    const setDistance = (a: string, b: string, value: number): void => {
        if (a !== b) {
            distance.set(pairKey(a, b), value);
        }
    };
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            setDistance(taxa[i] as string, taxa[j] as string, matrix[i]?.[j] ?? 0);
        }
    }

    let clusters: Cluster[] = taxa.map((taxon) => ({ key: taxon, order: [taxon] }));
    const parentMap = new Map<string, string | null>(taxa.map((taxon) => [taxon, null]));
    const nodeIds: string[] = [...taxa];
    let mergeCounter = 0;

    let step = 0;
    const snapshot = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, nodeIds).map((node) => ({
            ...node,
            state: states.get(node.label) ?? "unvisited",
        })),
        edges: makeTreeEdges(parentMap, nodeIds).map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: { clusters: clusters.map((cluster) => cluster.key), ...meta },
    });

    yield snapshot(
        `Read ${n} taxa and their pairwise distances.`,
        0,
        new Map(taxa.map((taxon) => [taxon, "visited"])),
    );
    step += 1;

    while (clusters.length > 3) {
        const m = clusters.length;
        const rowSum = new Map<string, number>();
        for (const cluster of clusters) {
            let sum = 0;
            for (const other of clusters) {
                sum += getDistance(cluster.key, other.key);
            }
            rowSum.set(cluster.key, sum);
        }
        yield snapshot(
            `Round with ${m} clusters: row sums are ${clusters
                .map((cluster) => `${cluster.key}:${(rowSum.get(cluster.key) ?? 0).toFixed(2)}`)
                .join(", ")}.`,
            1,
            new Map(clusters.map((cluster) => [cluster.key, "active"])),
            { m },
        );
        step += 1;

        let bestPair: [Cluster, Cluster] | null = null;
        let bestQ = Number.POSITIVE_INFINITY;
        for (let i = 0; i < clusters.length; i += 1) {
            for (let j = i + 1; j < clusters.length; j += 1) {
                const a = clusters[i] as Cluster;
                const b = clusters[j] as Cluster;
                const q =
                    (m - 2) * getDistance(a.key, b.key) -
                    (rowSum.get(a.key) ?? 0) -
                    (rowSum.get(b.key) ?? 0);
                const pairStates = new Map<string, EntityState>();
                for (const cluster of clusters) {
                    clusterStates(cluster, pairStates, a.key, b.key);
                }
                yield snapshot(
                    `Q(${a.key}, ${b.key}) = ${q.toFixed(2)}.`,
                    2,
                    pairStates,
                    { pair: `${a.key},${b.key}`, q },
                );
                step += 1;
                const better =
                    q < bestQ - 1e-12 ||
                    (Math.abs(q - bestQ) <= 1e-12 &&
                        (bestPair === null ||
                            `${a.key},${b.key}` < `${(bestPair[0] as Cluster).key},${(bestPair[1] as Cluster).key}`));
                if (better) {
                    bestQ = q;
                    bestPair = [a, b];
                }
            }
        }

        if (!bestPair) {
            break;
        }
        const [first, second] = bestPair;
        yield snapshot(
            `Choose ${first.key} and ${second.key} with the smallest Q = ${bestQ.toFixed(2)}.`,
            3,
            new Map([
                [first.key, "comparing"],
                [second.key, "comparing"],
            ]),
            { pair: `${first.key},${second.key}`, q: bestQ },
        );
        step += 1;

        mergeCounter += 1;
        const mergedKey = `m${mergeCounter}`;
        parentMap.set(first.key, mergedKey);
        parentMap.set(second.key, mergedKey);
        parentMap.set(mergedKey, null);
        nodeIds.push(mergedKey);
        const merged: Cluster = {
            key: mergedKey,
            order: [...first.order, ...[...second.order].reverse()],
        };
        yield snapshot(
            `Merge into ${mergedKey}; the ordering becomes ${merged.order.join(" ")}.`,
            4,
            new Map([[mergedKey, "pivot"]]),
            { merged: mergedKey, order: [...merged.order] },
        );
        step += 1;

        clusters = clusters.filter(
            (cluster) => cluster.key !== first.key && cluster.key !== second.key,
        );
        for (const cluster of clusters) {
            const updated =
                (getDistance(first.key, cluster.key) +
                    getDistance(second.key, cluster.key) -
                    getDistance(first.key, second.key)) /
                2;
            setDistance(mergedKey, cluster.key, updated);
        }
        clusters.push(merged);
        yield snapshot(
            `Update distances from ${mergedKey} to the other ${clusters.length - 1} clusters.`,
            5,
            new Map([[mergedKey, "pivot"]]),
            { merged: mergedKey },
        );
        step += 1;
    }

    yield snapshot(
        `Three clusters remain; join their orderings into a circle.`,
        6,
        new Map(clusters.map((cluster) => [cluster.key, "sorted"])),
    );
    step += 1;

    const circularOrder = clusters.flatMap((cluster) => cluster.order);
    yield snapshot(
        `Circular ordering: ${circularOrder.join(" → ")}.`,
        7,
        new Map(clusters.map((cluster) => [cluster.key, "sorted"])),
        { order: circularOrder },
    );
}

function clusterStates(
    cluster: Cluster,
    states: Map<string, EntityState>,
    a: string,
    b: string,
): void {
    if (cluster.key === a || cluster.key === b) {
        states.set(cluster.key, "comparing");
    } else {
        states.set(cluster.key, "unvisited");
    }
}

const module: AlgorithmModule = {
    id: "neighbor-net",
    name: "Neighbor-Net Ordering",
    category: "tree",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        taxa: ["A", "B", "C", "D", "E"],
        distances: [
            [0, 5, 9, 9, 8],
            [5, 0, 10, 10, 9],
            [9, 10, 0, 6, 8],
            [9, 10, 6, 0, 8],
            [8, 9, 8, 8, 0],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "read the taxa and the pairwise distances",
        "while more than three clusters remain, compute row sums",
        "for every pair, evaluate Q = (m−2)d(i,j) − Σ d(i,k) − Σ d(j,k)",
        "choose the pair with the smallest Q",
        "merge the pair and concatenate one ordering with the reverse of the other",
        "update the distance from the merged cluster to every other cluster",
        "stop with three clusters and join their orderings",
        "return the circular ordering",
    ],
    education: {
        intuition:
            "Neighbor joining decides which taxa to merge, but throws away any sense of how they sit next to each other. Neighbor-Net keeps an ordering inside each cluster and concatenates orderings on every merge, so the final list places taxa that belong together next to each other on a circle. That circle is then used to extract compatible splits.",
        invariants: [
            "Each cluster's ordering contains exactly its member taxa, once each.",
            "Every merge removes two clusters and adds one, so the count drops by one.",
            "The distance table stays symmetric with a zero diagonal.",
        ],
        correctness:
            "The Q criterion is the standard neighbor-joining selection rule, so the merge order follows the same local optimality principle. Concatenating one ordering with the reverse of the other preserves every cluster's internal order while placing the two clusters side by side. After n − 3 merges exactly three clusters remain and their concatenation is a permutation of all taxa.",
        complexityRationale:
            "There are O(n) rounds. Each round evaluates O(n^2) pairs and updates O(n) distances, so the total is O(n^3). The distance map holds O(n^2) entries.",
        uses: [
            "Building phylogenetic networks from distance data",
            "Detecting conflicting signals that a single tree cannot show",
            "Producing circular orderings for split decomposition",
        ],
        references: [
            "Bryant and Moulton, Neighbor-Net: An Agglomerative Method for the Construction of Phylogenetic Networks, Molecular Biology and Evolution 21 (2004)",
            "Saitou and Nei, The Neighbor-Joining Method, Molecular Biology and Evolution 4 (1987)",
        ],
        workedExample:
            "With four taxa where A and B are close and C and D are close, the Q values favor merging A with B and C with D. The first merge produces ordering A B, the second produces C D, and joining the remaining orderings gives A B C D. Reversing the second cluster before concatenation is what prevents the two close pairs from being torn apart.",
    },
};

export default module;
