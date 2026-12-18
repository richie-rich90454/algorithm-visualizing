/**
 * davies-bouldin-index.ts - Davies-Bouldin Cluster Validity Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Davies-Bouldin index scores a clustering by how compact each cluster is
 * relative to how far apart clusters are. For every cluster it finds the most
 * similar other cluster, where similarity is the sum of the two scatters
 * divided by the distance between their centroids, and then averages those
 * worst-case ratios. A smaller index means tight, well-separated clusters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * k + k^2 * d) for n points, k clusters, and d dimensions
 *   Space: O(k^2) for the similarity matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The k by k block holds the pairwise similarity R_ij.
 *   - Row k holds each cluster's scatter S_i and row k+1 its centroid.
 *   - The current centroid, scatter, or pair is highlighted as it is computed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    points?: number[][];
    labels?: number[];
}

const distance = (p: number[], q: number[]): number => {
    let total = 0;
    for (let i = 0; i < Math.max(p.length, q.length); i += 1) {
        total += ((p[i] ?? 0) - (q[i] ?? 0)) ** 2;
    }
    return Math.sqrt(total);
};

interface CellSpec {
    id: string;
    label: string;
    value: number;
    state: EntityState;
    row: number;
    col: number;
}

function makeCells(specs: CellSpec[]): VisualEntity[] {
    return specs.map((spec) => ({
        id: spec.id,
        type: "cell" as const,
        label: spec.label,
        value: spec.value,
        state: spec.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: spec.row, col: spec.col },
    }));
}

/** The Davies-Bouldin generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.filter((p): p is number[] => Array.isArray(p))
            : [
                  [1, 1],
                  [1.5, 1.2],
                  [1.2, 0.8],
                  [5, 5],
                  [5.4, 4.8],
                  [4.7, 5.2],
                  [1.5, 5],
                  [1.2, 5.2],
              ];
    const labels =
        Array.isArray(task.labels) && task.labels.length === points.length
            ? task.labels
            : [0, 0, 0, 1, 1, 1, 2, 2];
    const k = Math.max(...labels) + 1;
    const dims = Math.max(1, ...points.map((point) => point.length));

    const centroids: number[][] = Array.from({ length: k }, () => new Array<number>(dims).fill(0));
    const sizes: number[] = Array.from({ length: k }, () => 0);
    const totals: number[] = Array.from({ length: k }, () => 0);
    const scatters: number[] = Array.from({ length: k }, () => 0);
    const rMatrix: number[][] = Array.from({ length: k }, () => Array.from({ length: k }, () => 0));
    const worst: number[] = Array.from({ length: k }, () => 0);
    const worstPartner: number[] = Array.from({ length: k }, () => -1);
    let step = 0;
    let db = 0;

    const specs = (active: string | null): CellSpec[] => {
        const cells: CellSpec[] = [];
        for (let i = 0; i < k; i += 1) {
            for (let j = 0; j < k; j += 1) {
                cells.push({
                    id: `r-${i}-${j}`,
                    label: `R${i}${j}=${(rMatrix[i]?.[j] ?? 0).toFixed(3)}`,
                    value: rMatrix[i]?.[j] ?? 0,
                    state:
                        active === `r-${i}-${j}` || active === `r-${j}-${i}`
                            ? "active"
                            : rMatrix[i]?.[j]
                              ? "visited"
                              : "idle",
                    row: i,
                    col: j,
                });
            }
        }
        for (let i = 0; i < k; i += 1) {
            cells.push({
                id: `s-${i}`,
                label: `S${i}=${scatters[i].toFixed(3)}`,
                value: scatters[i] ?? 0,
                state: active === `s-${i}` ? "active" : scatters[i] ? "visited" : "idle",
                row: k,
                col: i,
            });
            cells.push({
                id: `c-${i}`,
                label: `c${i}=(${(centroids[i]?.[0] ?? 0).toFixed(2)}, ${(centroids[i]?.[1] ?? 0).toFixed(2)})`,
                value: centroids[i]?.[0] ?? 0,
                state: active === `c-${i}` ? "active" : sizes[i] > 0 ? "visited" : "idle",
                row: k + 1,
                col: i,
            });
        }
        return cells;
    };

    yield {
        stepNumber: step,
        entities: makeCells(specs(null)),
        edges: [],
        description: `Reset ${k} centroids for ${points.length} points assigned to clusters ${labels.join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { k, pointCount: points.length },
    };
    step += 1;

    points.forEach((point, index) => {
        const cluster = labels[index] ?? 0;
        sizes[cluster] = (sizes[cluster] ?? 0) + 1;
        const centroid = centroids[cluster] ?? [];
        for (let d = 0; d < dims; d += 1) centroid[d] = (centroid[d] ?? 0) + (point[d] ?? 0);
        centroids[cluster] = centroid;
    });
    for (let i = 0; i < k; i += 1) {
        const size = Math.max(1, sizes[i] ?? 1);
        const centroid = centroids[i] ?? [];
        for (let d = 0; d < dims; d += 1) centroid[d] = (centroid[d] ?? 0) / size;
        centroids[i] = centroid;
        yield {
            stepNumber: step,
            entities: makeCells(specs(`c-${i}`)),
            edges: [],
            description: `Centroid of cluster ${i} over ${sizes[i]} points: (${(centroid[0] ?? 0).toFixed(3)}, ${(centroid[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { cluster: i, size: sizes[i] ?? 0, cx: centroid[0] ?? 0, cy: centroid[1] ?? 0 },
        };
        step += 1;
    }

    for (let i = 0; i < k; i += 1) {
        let total = 0;
        points.forEach((point, index) => {
            if ((labels[index] ?? 0) === i) total += distance(point, centroids[i] ?? [0, 0]);
        });
        totals[i] = total;
        yield {
            stepNumber: step,
            entities: makeCells(specs(`s-${i}`)),
            edges: [],
            description: `Accumulate distances from cluster ${i} points to its centroid: total ${total.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { cluster: i, total },
        };
        step += 1;
    }

    for (let i = 0; i < k; i += 1) {
        scatters[i] = (totals[i] ?? 0) / Math.max(1, sizes[i] ?? 1);
        yield {
            stepNumber: step,
            entities: makeCells(specs(`s-${i}`)),
            edges: [],
            description: `Scatter of cluster ${i}: S${i} = ${(totals[i] ?? 0).toFixed(3)} / ${sizes[i]} = ${(scatters[i] ?? 0).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { cluster: i, scatter: scatters[i] ?? 0 },
        };
        step += 1;
    }

    for (let i = 0; i < k; i += 1) {
        for (let j = i + 1; j < k; j += 1) {
            const separation = Math.max(
                distance(centroids[i] ?? [0, 0], centroids[j] ?? [0, 0]),
                1e-12,
            );
            const value = ((scatters[i] ?? 0) + (scatters[j] ?? 0)) / separation;
            (rMatrix[i] ?? [])[j] = value;
            (rMatrix[j] ?? [])[i] = value;
            yield {
                stepNumber: step,
                entities: makeCells(specs(`r-${i}-${j}`)),
                edges: [],
                description: `Pair (${i}, ${j}): R = (${(scatters[i] ?? 0).toFixed(3)} + ${(scatters[j] ?? 0).toFixed(3)}) / ${separation.toFixed(3)} = ${value.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, j, separation, r: value },
            };
            step += 1;
        }
    }

    for (let i = 0; i < k; i += 1) {
        let best = 0;
        let partner = -1;
        for (let j = 0; j < k; j += 1) {
            if (j !== i && (rMatrix[i]?.[j] ?? 0) > best) {
                best = rMatrix[i]?.[j] ?? 0;
                partner = j;
            }
        }
        worst[i] = best;
        worstPartner[i] = partner;
        yield {
            stepNumber: step,
            entities: makeCells(specs(`r-${i}-${partner}`)),
            edges: [],
            description: `Cluster ${i} keeps R = ${best.toFixed(3)} against its most similar partner ${partner}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { cluster: i, worst: best, partner },
        };
        step += 1;
    }

    db = worst.reduce((acc, value) => acc + value, 0) / Math.max(1, k);
    yield {
        stepNumber: step,
        entities: makeCells(specs(null)),
        edges: [],
        description: `Average the worst similarities: DB = ${db.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { db },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(specs(null)),
        edges: [],
        description: `Done: Davies-Bouldin index ${db.toFixed(4)} with worst partners (${worstPartner.join(", ")}); lower is better.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { db, worstPartner, worst, scatters, centroids },
    };
}

/** The Davies-Bouldin module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A good clustering has points close to their own centroid and centroids far apart. Davies-Bouldin measures exactly that trade-off for each pair: the sum of the two scatters divided by the centroid distance. For each cluster it keeps the worst partner, because a cluster is only as good as its most confusable neighbor, and then averages over clusters so one bad cluster cannot hide.",
        invariants: [
            "The scatter S_i is the mean Euclidean distance from cluster i points to its own centroid.",
            "The similarity matrix is symmetric with a zero diagonal.",
            "Each cluster's retained value is the maximum over all other clusters, so DB is at least zero.",
        ],
        correctness:
            "For a fixed clustering, averaging the points of each cluster gives its centroid, and averaging distances to that centroid gives its scatter, which is exactly the definition of the within-cluster dispersion. The pair ratio divides the combined dispersion by the between-centroid separation, so it is small when clusters are tight and far apart. Taking the maximum per cluster and averaging is the definition of the index, so the computed value equals the Davies-Bouldin index for that labeling.",
        complexityRationale:
            "Computing centroids and scatters touches each of the n points once, and filling the symmetric k by k matrix costs O(k^2 * d) distance evaluations in d dimensions. The only auxiliary storage beyond the input is the similarity matrix, which is O(k^2).",
        uses: [
            "Choosing the number of clusters by minimizing the index",
            "Comparing k-means, hierarchical, and density-based labelings",
            "Detecting over-segmented or overlapping clusters",
        ],
        references: [
            "Davies and Bouldin, A Cluster Separation Measure, IEEE Transactions on Pattern Analysis and Machine Intelligence, 1979",
            "Rousseeuw, Silhouettes: a Graphical Aid to the Interpretation and Validation of Cluster Analysis, 1987",
        ],
        workedExample:
            "Three tight groups - around (1.2, 1), (5, 5), and (1.35, 5.1) - have scatters near 0.3. The closest pair is the two upper groups, whose centroids are about 3.65 apart, giving R = (0.3 + 0.3) / 3.65 = 0.16. The other pairs are farther apart and ratio smaller, so each cluster keeps about 0.16 and DB is about 0.16, much lower than a random labeling would produce.",
    },
    id: "davies-bouldin-index",
    name: "Davies-Bouldin Index",
    category: "statistics-probability",
    complexity: { time: "O(n * k + k^2 * d)", space: "O(k^2)" },
    defaultInput: {
        points: [
            [1, 1],
            [1.5, 1.2],
            [1.2, 0.8],
            [5, 5],
            [5.4, 4.8],
            [4.7, 5.2],
            [1.5, 5],
            [1.2, 5.2],
        ],
        labels: [0, 0, 0, 1, 1, 1, 2, 2],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "assign each point to its cluster and reset the centroids",
        "for each cluster: average its points to get the centroid",
        "for each point: add its distance to its cluster centroid",
        "divide each total by the cluster size to get the scatter S_i",
        "for each pair: R_ij = (S_i + S_j) / distance(centroid_i, centroid_j)",
        "for each cluster: keep the largest R_ij over all other clusters",
        "average the kept values to obtain the Davies-Bouldin index",
        "done: report the index and each cluster's worst partner",
    ],
};

export default module;
