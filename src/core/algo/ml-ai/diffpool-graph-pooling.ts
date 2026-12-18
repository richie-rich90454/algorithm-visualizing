/**
 * diffpool-graph-pooling.ts - DiffPool Differentiable Graph Pooling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DiffPool learns a soft, differentiable coarsening of a graph instead of a
 * fixed rule like "keep the highest-degree nodes". At each pooling layer a
 * small graph network produces an assignment matrix S whose rows are softmax
 * distributions over k clusters. Node features are pooled by S transposed
 * times X, the adjacency is pooled by S transposed times A times S, and two
 * auxiliary objectives keep the assignment honest: a link prediction loss that
 * asks S S transposed to explain the original edges, and an entropy term that
 * pushes each row toward a confident choice. Stacking the layers yields a
 * hierarchy that a downstream classifier can consume.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(layers * (n^2 * k + n * k^2))
 *   Space: O(n^2 + n * k) for the adjacency, features, and assignment
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are drawn on a circle with their edges; the current node is
 *     highlighted while its assignment row is computed.
 *   - After pooling, k supernodes replace the graph and carry the pooled
 *     features and weighted edges.
 *   - meta records S, the pooled matrices, and both auxiliary losses.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface DiffPoolInput {
    features?: number[];
    edges?: [number, number][];
    clusters?: number[];
}

const BETA = 0.5;
const ENTROPY_WEIGHT = 0.01;

/** Unit circle position for node index i of n. */
function position(i: number, n: number): { x: number; y: number } {
    const angle = (2 * Math.PI * i) / Math.max(1, n);
    return { x: 180 + 110 * Math.cos(angle), y: 160 + 110 * Math.sin(angle) };
}

/** Node entities on a circle. */
function nodeEntities(prefix: string, values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => {
        const { x, y } = position(index, values.length);
        let state: EntityState = "idle";
        if (index === active) {
            state = "active";
        } else if (active >= 0 && index < active) {
            state = "visited";
        } else if (active < 0) {
            state = "sorted";
        }
        return {
            id: `${prefix}${index}`,
            type: "node" as const,
            label: `${prefix}${index}=${value.toFixed(3)}`,
            value,
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

/** Edge list from an adjacency matrix, keeping only i < j. */
function displayEdges(prefix: string, adjacency: number[][], state: EntityState): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 0; i < adjacency.length; i += 1) {
        for (let j = i + 1; j < adjacency.length; j += 1) {
            const weight = adjacency[i]?.[j] ?? 0;
            if (weight > 0) {
                edges.push({
                    id: `${prefix}-edge-${i}-${j}`,
                    sourceId: `${prefix}${i}`,
                    targetId: `${prefix}${j}`,
                    label: weight === 1 ? "" : weight.toFixed(2),
                    state,
                    directed: false,
                });
            }
        }
    }
    return edges;
}

/** Prototype scalar for cluster j of k, spread evenly over [-1, 1]. */
function prototype(j: number, k: number): number {
    return k === 1 ? 0 : -1 + (2 * j) / (k - 1);
}

/** Row-wise softmax with the max-shift for stability. */
function softmax(row: number[]): number[] {
    const max = Math.max(...row);
    const exps = row.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** DiffPool generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DiffPoolInput | null) ?? {};
    let features: number[] = Array.isArray(task.features)
        ? task.features.map((value) => Number(value) || 0)
        : [0.2, 0.9, 0.5, 1.4, 1.1, 1.6];
    const initialEdges: [number, number][] = Array.isArray(task.edges)
        ? task.edges
        : [
              [0, 1],
              [1, 2],
              [2, 3],
              [3, 4],
              [4, 5],
              [0, 5],
          ];
    const clusterPlan = (
        Array.isArray(task.clusters) && task.clusters.length > 0 ? task.clusters : [3, 2]
    ).slice(0, 16);

    const n0 = features.length;
    let adjacency: number[][] = Array.from({ length: n0 }, () =>
        Array.from({ length: n0 }, () => 0),
    );
    for (const [a, b] of initialEdges) {
        if (a >= 0 && a < n0 && b >= 0 && b < n0 && a !== b) {
            adjacency[a]![b] = 1;
            adjacency[b]![a] = 1;
        }
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: nodeEntities("v", features, -1),
        edges: displayEdges("v", adjacency, "idle"),
        description: `Start with ${features.length} nodes and ${initialEdges.length} edges; plan ${clusterPlan.length} pooling layer(s).`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { nodes: features.length, edges: initialEdges.length, features: [...features] },
    };
    step += 1;

    for (let layer = 0; layer < clusterPlan.length; layer += 1) {
        const n = features.length;
        const k = Math.max(1, Math.min(clusterPlan[layer] ?? 2, n));
        const prefix = `L${layer}-`;

        const degree = adjacency.map((row) => row.reduce((sum, value) => sum + value, 0));
        const graphEdges = displayEdges(prefix, adjacency, "path");

        yield {
            stepNumber: step,
            entities: nodeEntities(prefix, features, -1),
            edges: graphEdges,
            description: `Layer ${layer + 1}: pooling ${n} nodes into ${k} clusters.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { layer, n, k, features: [...features] },
        };
        step += 1;

        const logits: number[][] = features.map((value, i) => {
            const neighborMean =
                degree[i]! > 0
                    ? adjacency[i]!.reduce(
                          (sum, weight, j) => sum + weight * (features[j] ?? 0),
                          0,
                      ) / degree[i]!
                    : 0;
            const signal = value + BETA * neighborMean;
            return Array.from({ length: k }, (_v, j) => signal * prototype(j, k));
        });

        for (let i = 0; i < n; i += 1) {
            yield {
                stepNumber: step,
                entities: nodeEntities(prefix, features, i),
                edges: graphEdges,
                description: `Node ${i} (value ${(features[i] ?? 0).toFixed(3)}, degree ${degree[i]}) gets logits ${logits[i]!.map((v) => v.toFixed(3)).join(", ")}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: {
                    layer,
                    node: i,
                    logits: logits[i] ?? [],
                    logitsAll: logits.map((row) => [...row]),
                },
            };
            step += 1;
        }

        const assignment: number[][] = [];
        for (let i = 0; i < n; i += 1) {
            assignment.push(softmax(logits[i] ?? []));
            yield {
                stepNumber: step,
                entities: nodeEntities(prefix, features, i),
                edges: graphEdges,
                description: `Softmax of node ${i}: ${assignment[i]!.map((v) => v.toFixed(3)).join(", ")}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: {
                    layer,
                    node: i,
                    row: assignment[i] ?? [],
                    assignment: assignment.map((row) => [...row]),
                },
            };
            step += 1;
        }

        const pooledFeatures = Array.from({ length: k }, (_v, j) =>
            features.reduce((sum, value, i) => sum + (assignment[i]?.[j] ?? 0) * value, 0),
        );
        const poolPrefix = `${prefix}pool-`;
        yield {
            stepNumber: step,
            entities: nodeEntities(poolPrefix, pooledFeatures, -1),
            edges: [],
            description: `Pooled features X' = S transposed X: ${pooledFeatures.map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: {
                layer,
                pooledFeatures: [...pooledFeatures],
                assignment: assignment.map((row) => [...row]),
            },
        };
        step += 1;

        const pooledAdjacency = Array.from({ length: k }, (_v, j) =>
            Array.from({ length: k }, (_w, l) => {
                let sum = 0;
                for (let i = 0; i < n; i += 1) {
                    for (let m = 0; m < n; m += 1) {
                        sum +=
                            (assignment[i]?.[j] ?? 0) *
                            (adjacency[i]?.[m] ?? 0) *
                            (assignment[m]?.[l] ?? 0);
                    }
                }
                return sum;
            }),
        );
        yield {
            stepNumber: step,
            entities: nodeEntities(poolPrefix, pooledFeatures, -1),
            edges: displayEdges(poolPrefix, pooledAdjacency, "path"),
            description: `Pooled adjacency A' = S transposed A S is a ${k} by ${k} matrix.`,
            codeLineNumber: 5,
            layout: "graph",
            meta: { layer, pooledAdjacency: pooledAdjacency.map((row) => [...row]) },
        };
        step += 1;

        let linkLoss = 0;
        for (let i = 0; i < n; i += 1) {
            for (let m = 0; m < n; m += 1) {
                let dot = 0;
                for (let j = 0; j < k; j += 1) {
                    dot += (assignment[i]?.[j] ?? 0) * (assignment[m]?.[j] ?? 0);
                }
                linkLoss += ((adjacency[i]?.[m] ?? 0) - dot) ** 2;
            }
        }
        linkLoss /= Math.max(1, n * n);
        yield {
            stepNumber: step,
            entities: nodeEntities(poolPrefix, pooledFeatures, -1),
            edges: displayEdges(poolPrefix, pooledAdjacency, "path"),
            description: `Link prediction loss ||A - S S transposed||^2 / n^2 = ${linkLoss.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "graph",
            meta: { layer, linkLoss },
        };
        step += 1;

        let entropy = 0;
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < k; j += 1) {
                const value = assignment[i]?.[j] ?? 0;
                entropy -= value * Math.log(value + 1e-12);
            }
        }
        entropy /= Math.max(1, n);
        yield {
            stepNumber: step,
            entities: nodeEntities(poolPrefix, pooledFeatures, -1),
            edges: displayEdges(poolPrefix, pooledAdjacency, "path"),
            description: `Mean assignment entropy is ${entropy.toFixed(6)}; total auxiliary loss ${(linkLoss + ENTROPY_WEIGHT * entropy).toFixed(6)}.`,
            codeLineNumber: 7,
            layout: "graph",
            meta: { layer, entropy, auxiliary: linkLoss + ENTROPY_WEIGHT * entropy },
        };
        step += 1;

        features = pooledFeatures;
        adjacency = pooledAdjacency;
    }

    yield {
        stepNumber: step,
        entities: nodeEntities("final-", features, -1),
        edges: displayEdges("final-", adjacency, "sorted"),
        description: `Done: coarsened to ${features.length} nodes with features ${features.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 8,
        layout: "graph",
        meta: { layers: clusterPlan.length, features: [...features] },
    };
}

/** DiffPool module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A graph classifier cannot keep every node forever, and dropping nodes by a fixed rule throws away structure. DiffPool instead lets the model decide how to merge: each node gets a soft membership over k clusters, features are averaged with those weights, and edges are summed with the membership on both ends. The auxiliary losses act as a leash, forcing the assignment to stay faithful to the original graph while the entropy term discourages mushy half-merges.",
        invariants: [
            "Every row of the assignment matrix is a probability distribution over the k clusters.",
            "Pooled features and pooled adjacency are computed with the same assignment matrix.",
            "The pooled adjacency is symmetric because the original adjacency and the assignment are.",
        ],
        correctness:
            "The pooled matrices are exactly S transposed X and S transposed A S, so a learned node feature propagates to each cluster with weight S_ij. The link prediction loss measures the Frobenius distance between A and the low-rank reconstruction S S transposed, which is minimized when the assignment preserves adjacency structure. Because each row of S lies on the simplex, the pooled adjacency entries are convex combinations of original edge weights and cannot exceed the total edge mass.",
        complexityRationale:
            "Forming S costs O(n * k), pooled features O(n * k), and pooled adjacency O(n^2 * k + n * k^2) per layer because of the double matrix product. The adjacency and assignment are the dominant storage at O(n^2 + n * k).",
        uses: [
            "Hierarchical graph classification and molecular property prediction",
            "Coarsening large graphs before a downstream message-passing network",
            "Learning interpretable cluster memberships for nodes",
        ],
        references: [
            "Ying et al., Hierarchical Graph Representation Learning with Differentiable Pooling, NeurIPS 2018",
            "Kipf and Welling, Semi-Supervised Classification with Graph Convolutional Networks, ICLR 2017",
        ],
        workedExample:
            "Three nodes in a triangle all with value 1 and two clusters: the logits are proportional to the signal times the prototypes -1 and 1, so the softmax assignments are about (0.12, 0.88) for a strong positive signal. Pooling sums the features into two supernodes and the six directed adjacency entries collapse into a weighted two-by-two matrix whose total mass is still six.",
    },
    id: "diffpool-graph-pooling",
    name: "DiffPool Graph Pooling",
    category: "ml-ai",
    complexity: { time: "O(layers * (n^2 k + n k^2))", space: "O(n^2 + n k)" },
    defaultInput: {
        features: [0.2, 0.9, 0.5, 1.4, 1.1, 1.6],
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
            [4, 5],
            [0, 5],
        ],
        clusters: [3, 2],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize node features X and adjacency A",
        "for each pooling layer with k clusters",
        "compute assignment logits from each node and its neighbors",
        "softmax each row to get the assignment matrix S",
        "pool features as X' = S transposed times X",
        "pool adjacency as A' = S transposed times A times S",
        "add the link prediction loss between S S transposed and A",
        "add the entropy regularizer of the assignment rows",
        "done: report the pooled features, pooled adjacency, and auxiliary losses",
    ],
};

export default module;
