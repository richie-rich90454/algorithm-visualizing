/**
 * routing-transformer.ts - Routing Transformer Attention
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dense self-attention lets every token look at every other token, which costs
 * quadratic time and memory. The Routing Transformer groups tokens into
 * clusters with online k-means, and each token attends only to the tokens in
 * its own cluster. Because the clusters follow content rather than position,
 * related tokens stay connected even when they are far apart in the sequence.
 * This module runs one-dimensional k-means on the token values, then computes
 * the sparse attention weights and the resulting outputs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n * I + n^2) for n tokens, k clusters, and I k-means iterations
 *   Space: O(n^2) for the drawn attention weights, O(n) for the state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Tokens are nodes placed by sequence index and value.
 *   - Cluster members share a color; the active token is yellow.
 *   - Attention edges are drawn with their softmax weight as the label.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface RoutingInput {
    values?: number[];
    clusters?: number;
    seed?: number;
    maxIterations?: number;
}

/** Deterministic 32-bit generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export interface KMeansStep {
    centroids: number[];
    assignments: number[];
    updated: number[];
    changed: boolean;
}

export interface KMeansResult {
    centroids: number[];
    assignments: number[];
    history: KMeansStep[];
}

/** One-dimensional k-means with seeded centroid initialization. */
export function kmeans1d(
    values: number[],
    clusters: number,
    seed: number,
    maxIterations: number,
): KMeansResult {
    const n = values.length;
    const k = Math.max(1, Math.min(clusters, n));
    const order = Array.from({ length: n }, (_, i) => i);
    const rng = makeRng(seed);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i]!;
        order[i] = order[j]!;
        order[j] = tmp;
    }
    let centroids = order.slice(0, k).map((index) => values[index] ?? 0);
    let assignments = new Array<number>(n).fill(-1);
    const history: KMeansStep[] = [];
    for (let iter = 0; iter < maxIterations; iter += 1) {
        const next = values.map((value) => {
            let best = 0;
            let bestDistance = Infinity;
            centroids.forEach((centroid, ci) => {
                const distance = Math.abs(value - centroid);
                if (distance < bestDistance - 1e-12) {
                    bestDistance = distance;
                    best = ci;
                }
            });
            return best;
        });
        const changed = next.some((cluster, index) => cluster !== assignments[index]);
        assignments = next;
        const sums = centroids.map(() => 0);
        const counts = centroids.map(() => 0);
        assignments.forEach((cluster, index) => {
            sums[cluster] = (sums[cluster] ?? 0) + (values[index] ?? 0);
            counts[cluster] = (counts[cluster] ?? 0) + 1;
        });
        const updated = centroids.map((centroid, ci) =>
            (counts[ci] ?? 0) > 0 ? (sums[ci] ?? 0) / (counts[ci] ?? 1) : centroid,
        );
        history.push({
            centroids: [...centroids],
            assignments: [...assignments],
            updated,
            changed,
        });
        centroids = updated;
        if (!changed) {
            break;
        }
    }
    return { centroids, assignments, history };
}

/** Numerically stable softmax. */
function softmax(scores: number[]): number[] {
    if (scores.length === 0) {
        return [];
    }
    const max = Math.max(...scores);
    const exps = scores.map((score) => Math.exp(score - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Sparse attention restricted to each token's k-means cluster. */
export function routingAttention(
    values: number[],
    assignments: number[],
): { weights: number[][]; outputs: number[] } {
    const n = values.length;
    const weights: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const outputs: number[] = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i += 1) {
        const members: number[] = [];
        for (let j = 0; j < n; j += 1) {
            if (assignments[j] === assignments[i]) {
                members.push(j);
            }
        }
        const scores = members.map((j) => -Math.abs((values[i] ?? 0) - (values[j] ?? 0)));
        const probs = softmax(scores);
        members.forEach((j, index) => {
            weights[i]![j] = probs[index] ?? 0;
            outputs[i] = (outputs[i] ?? 0) + (probs[index] ?? 0) * (values[j] ?? 0);
        });
    }
    return { weights, outputs };
}

const CLUSTER_STATES: EntityState[] = ["visited", "comparing", "highlight", "path"];

function clusterState(cluster: number, activeCluster: number): EntityState {
    if (cluster === activeCluster) {
        return "active";
    }
    return CLUSTER_STATES[cluster % CLUSTER_STATES.length] ?? "idle";
}

function makeNodes(
    values: number[],
    assignments: number[],
    centroids: number[],
    outputs: number[],
    active: number,
    activeCluster: number,
    statesByCluster: boolean,
): VisualEntity[] {
    return values.map((value, index) => {
        const cluster = assignments[index] ?? 0;
        const state: EntityState = statesByCluster
            ? clusterState(cluster, activeCluster)
            : index === active
              ? "active"
              : (assignments[index] ?? 0) === (assignments[active] ?? 0)
                ? "comparing"
                : "idle";
        return {
            id: `token-${index}`,
            type: "node",
            label: value.toFixed(2),
            value,
            state,
            x: index * 70,
            y: 180 - value * 90,
            width: 0,
            height: 0,
            metadata: {
                index,
                value,
                cluster,
                centroid: centroids[cluster] ?? 0,
                output: outputs[index] ?? 0,
            },
        };
    });
}

function attentionEdges(weights: number[][], active: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    const row = weights[active] ?? [];
    row.forEach((weight, target) => {
        if (weight > 0.02) {
            edges.push({
                id: `att-${active}-${target}`,
                sourceId: `token-${active}`,
                targetId: `token-${target}`,
                label: weight.toFixed(2),
                state: "path",
                directed: true,
            });
        }
    });
    return edges;
}

/** The routing transformer generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RoutingInput | null) ?? {};
    const values =
        Array.isArray(task.values) && task.values.length >= 2
            ? task.values.map((value) => Number(value))
            : [0.2, 0.9, 0.35, 1.2, 0.5, 1.5];
    const clusters = Math.max(1, Math.floor(Number(task.clusters ?? 2)) || 2);
    const seed = typeof task.seed === "number" ? task.seed : 5;
    const maxIterations = Math.min(
        100,
        Math.max(1, Math.floor(Number(task.maxIterations ?? 8)) || 8),
    );

    const kmeans = kmeans1d(values, clusters, seed, maxIterations);
    const { weights, outputs } = routingAttention(values, kmeans.assignments);
    let step = 0;

    const meta = (extra: Record<string, number | number[] | number[][] | boolean> = {}) => ({
        values: [...values],
        clusters: Math.min(clusters, values.length),
        centroids: [...kmeans.centroids],
        assignments: [...kmeans.assignments],
        outputs: [...outputs],
        weights: weights.map((row) => [...row]),
        ...extra,
    });

    yield {
        stepNumber: step,
        entities: makeNodes(
            values,
            new Array(values.length).fill(0),
            kmeans.centroids,
            outputs,
            -1,
            -1,
            false,
        ),
        edges: [],
        description: `Routing transformer on ${values.length} tokens with ${Math.min(clusters, values.length)} clusters and seed ${seed}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: meta(),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(
            values,
            new Array(values.length).fill(0),
            kmeans.centroids,
            outputs,
            -1,
            -1,
            true,
        ),
        edges: [],
        description: `Initial centroids from seeded token choices: ${kmeans.centroids.map((c) => c.toFixed(3)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: meta(),
    };
    step += 1;

    for (const [iter, entry] of kmeans.history.entries()) {
        yield {
            stepNumber: step,
            entities: makeNodes(values, entry.assignments, entry.centroids, outputs, -1, -1, true),
            edges: [],
            description: `k-means iteration ${iter + 1}: reassign tokens to their nearest centroid.`,
            codeLineNumber: 2,
            layout: "point",
            meta: meta({
                iteration: iter,
                assignments: [...entry.assignments],
                centroids: [...entry.centroids],
            }),
        };
        step += 1;

        for (let i = 0; i < values.length; i += 1) {
            yield {
                stepNumber: step,
                entities: makeNodes(
                    values,
                    entry.assignments,
                    entry.centroids,
                    outputs,
                    i,
                    entry.assignments[i] ?? 0,
                    false,
                ),
                edges: [],
                description: `Token ${i} (${(values[i] ?? 0).toFixed(2)}) joins cluster ${entry.assignments[i]}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: meta({ iteration: iter, active: i }),
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeNodes(values, entry.assignments, entry.updated, outputs, -1, -1, true),
            edges: [],
            description: `Centroids update to ${entry.updated.map((c) => c.toFixed(3)).join(", ")}${entry.changed ? "." : "; assignments are stable."}`,
            codeLineNumber: 4,
            layout: "point",
            meta: meta({ iteration: iter, centroids: [...entry.updated], changed: entry.changed }),
        };
        step += 1;
    }

    for (let i = 0; i < values.length; i += 1) {
        const members = kmeans.assignments
            .map((cluster, index) => ({ cluster, index }))
            .filter((pair) => pair.cluster === kmeans.assignments[i])
            .map((pair) => pair.index);
        yield {
            stepNumber: step,
            entities: makeNodes(
                values,
                kmeans.assignments,
                kmeans.centroids,
                outputs,
                i,
                kmeans.assignments[i] ?? 0,
                false,
            ),
            edges: [],
            description: `Token ${i} gathers its ${members.length} cluster member(s): {${members.join(", ")}}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: meta({ active: i, members }),
        };
        step += 1;

        const row = weights[i] ?? [];
        yield {
            stepNumber: step,
            entities: makeNodes(
                values,
                kmeans.assignments,
                kmeans.centroids,
                outputs,
                i,
                kmeans.assignments[i] ?? 0,
                false,
            ),
            edges: attentionEdges(weights, i),
            description: `Softmax over negative distances within the cluster: ${members.map((j) => `${j}:${(row[j] ?? 0).toFixed(3)}`).join(", ")}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: meta({ active: i }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(
                values,
                kmeans.assignments,
                kmeans.centroids,
                outputs,
                i,
                kmeans.assignments[i] ?? 0,
                false,
            ),
            edges: attentionEdges(weights, i),
            description: `Weighted output for token ${i} is ${(outputs[i] ?? 0).toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "point",
            meta: meta({ active: i }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(values, kmeans.assignments, kmeans.centroids, outputs, -1, -1, true),
        edges: [],
        description: `Done: assignments ${kmeans.assignments.join(", ")} with centroids ${kmeans.centroids.map((c) => c.toFixed(3)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "point",
        meta: meta({ done: true }),
    };
}

/** The routing transformer module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Most tokens do not need to talk to most other tokens. If similar tokens are grouped first, attention can run inside each group and skip the rest. Routing attention does the grouping with k-means on the queries, so the groups follow meaning rather than adjacency, and the cost of attention drops to the size of a cluster instead of the whole sequence.",
        invariants: [
            "Every token belongs to exactly one cluster.",
            "A token's attention row is zero outside its own cluster and sums to one inside it.",
            "Centroids are the means of their members after each update, except for empty clusters.",
            "The number of clusters never exceeds the number of tokens.",
        ],
        correctness:
            "Lloyd's algorithm alternates two steps that never increase the within-cluster sum of squared distances: assignment picks the nearest centroid, and the mean of a cluster is its minimizer. It therefore terminates at a stable partition, possibly a local optimum, which is why several initializations are used in practice. Given the partition, each attention row is a softmax over exactly the members of that cluster, so the weights are nonnegative and sum to one, and the output is a convex combination of member values. The seeded initialization makes the whole run reproducible.",
        complexityRationale:
            "Each k-means iteration assigns n tokens against k centroids and recomputes k means, which is O(n k). Computing the sparse attention visits every pair to build the rows, which is O(n^2) in this teaching implementation, though a real routing transformer touches only members and runs in O(n c) for average cluster size c. The full weight matrix is O(n^2) space here.",
        uses: [
            "Long-document language modeling with content-based sparsity",
            "Efficient attention in vision and speech backbones",
            "Clustering-based retrieval where queries and keys share a route",
        ],
        references: [
            "Roy, Saffar, Vaswani, and Grangier, Efficient Content-Based Sparse Attention with Routing Transformers, TACL, 2021",
            "Lloyd, Least Squares Quantization in PCM, IEEE Transactions on Information Theory, 1982",
            "Vaswani et al., Attention Is All You Need, NeurIPS, 2017",
        ],
        workedExample:
            "For the six values 0.2, 0.9, 0.35, 1.2, 0.5, 1.5 and two clusters, the low group centers near 0.4 and the high group near 1.4. Token 0 attends only to the three low tokens, with weights largest for the closest value, and its output stays near 0.4 rather than being pulled toward 1.5.",
    },
    id: "routing-transformer",
    name: "Routing Transformer Attention",
    category: "ml-ai",
    complexity: { time: "O(k n I + n^2)", space: "O(n^2)" },
    defaultInput: {
        values: [0.2, 0.9, 0.35, 1.2, 0.5, 1.5],
        clusters: 2,
        seed: 5,
        maxIterations: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the token values, the cluster count, and the seed",
        "initialize centroids from seeded token choices",
        "repeat until assignments stop changing",
        "assign each token to its nearest centroid",
        "recompute each centroid as the mean of its members",
        "for each token gather the keys that share its cluster",
        "score keys by negative distance and softmax within the cluster",
        "form the output as the weighted sum of member values",
        "done: report assignments, centroids, and outputs",
    ],
};

export default module;
