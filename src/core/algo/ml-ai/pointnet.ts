/**
 * pointnet.ts - PointNet Symmetric Feature Aggregation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PointNet processes an unordered set of points without voxelizing it. Every
 * point passes through the same small multilayer perceptron, so the network
 * has no notion of ordering. A symmetric max pooling operation then collapses
 * the per-point features into one global descriptor: the coordinate-wise
 * maximum. Because a maximum does not care about order, the descriptor is
 * permutation invariant by construction. A final linear layer turns the
 * descriptor into class scores. This demo uses fixed weights so the forward
 * pass is fully deterministic and every intermediate value can be checked.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d * f) for n points and feature widths d, f
 *   Space: O(n * f) for the per-point features
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each input point is a node at its coordinates.
 *   - The global descriptor and the class scores are separate nodes; edges
 *     connect the descriptor to each score.
 *   - Meta carries every intermediate feature vector for verification.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const W1: number[][] = [
    [1, 0.5, -0.5, 0],
    [-0.5, 1, 0.5, -1],
];
const B1 = [0.1, -0.1, 0.05, 0];
const W2: number[][] = [
    [1, -0.5, 0.2],
    [0.5, 1, -0.3],
    [-0.2, 0.5, 1],
    [0.3, -0.4, 0.6],
];
const B2 = [0.05, 0, -0.1];
const W3: number[][] = [
    [1, -1, 0.2],
    [-0.5, 0.8, 0.6],
];
const B3 = [0.1, -0.1];

/** Fixed parameters, exported so tests can replay the forward pass independently. */
export const POINTNET_WEIGHTS = { W1, B1, W2, B2, W3, B3 };

function linearLayer(input: number[], weights: number[][], bias: number[]): number[] {
    return weights.map((row, index) => {
        let total = bias[index] ?? 0;
        row.forEach((weight, column) => {
            total += weight * (input[column] ?? 0);
        });
        return total;
    });
}

function relu(values: number[]): number[] {
    return values.map((value) => Math.max(0, value));
}

function pointFeatures(point: number[]): { hidden: number[]; features: number[] } {
    const hidden = relu(linearLayer(point, W1, B1));
    const features = relu(linearLayer(hidden, W2, B2));
    return { hidden, features };
}

function elementwiseMax(a: number[], b: number[]): number[] {
    return a.map((value, index) => Math.max(value, b[index] ?? 0));
}

function softmax(values: number[]): number[] {
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function formatVector(values: number[]): string {
    return `[${values.map((value) => value.toFixed(2)).join(", ")}]`;
}

function makeEntities(
    points: number[][],
    active: number,
    global: number[],
    logits: number[],
    probabilities: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `p${index}`,
        value: `(${(point[0] ?? 0).toFixed(1)}, ${(point[1] ?? 0).toFixed(1)})`,
        state: (index === active ? "active" : active >= 0 && index < active ? "visited" : "idle") as EntityState,
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, px: point[0] ?? 0, py: point[1] ?? 0 },
    }));
    entities.push({
        id: "global",
        type: "node",
        label: `g=${formatVector(global)}`,
        value: formatVector(global),
        state: active >= points.length ? "highlight" : "idle",
        x: 0,
        y: -1.8,
        width: 0,
        height: 0,
        metadata: { g0: global[0] ?? 0, g1: global[1] ?? 0, g2: global[2] ?? 0 },
    });
    logits.forEach((logit, index) => {
        entities.push({
            id: `logit-${index}`,
            type: "node",
            label: `z${index}=${logit.toFixed(3)}`,
            value: logit,
            state: (probabilities.length > 0 ? "sorted" : "comparing") as EntityState,
            x: 1.4 + 1.1 * index,
            y: -1.8,
            width: 0,
            height: 0,
            metadata: { index, logit, probability: probabilities[index] ?? 0 },
        });
    });
    return entities;
}

function makeEdges(): VisualEdge[] {
    return [
        {
            id: "edge-global-0",
            sourceId: "global",
            targetId: "logit-0",
            label: "",
            state: "idle",
            directed: true,
        },
        {
            id: "edge-global-1",
            sourceId: "global",
            targetId: "logit-1",
            label: "",
            state: "idle",
            directed: true,
        },
    ];
}

/** The PointNet generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][] } | null) ?? {};
    const points =
        Array.isArray(task.points) && task.points.length > 0
            ? task.points.map((point) => [Number(point[0] ?? 0), Number(point[1] ?? 0)])
            : [
                  [0.2, 0.1],
                  [0.8, 0.7],
                  [-0.5, 0.4],
                  [0.1, -0.6],
                  [-0.7, -0.3],
              ];
    const edges = makeEdges();
    let step = 0;
    let global = [0, 0, 0];
    const featureRows: number[][] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        logits: number[] = [],
        probabilities: number[] = [],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = makeEntities(points, active, global, logits, probabilities);
        // Edges may only reference entities that exist in this frame; the
        // logit nodes appear only once the classifier produces them.
        const present = new Set(entities.map((entity) => entity.id));
        return {
            stepNumber: step,
            entities,
            edges: edges.filter((edge) => present.has(edge.sourceId) && present.has(edge.targetId)),
            description,
            codeLineNumber,
            layout: "point",
            meta: {
                global: [...global],
                pointCount: points.length,
                ...extra,
            },
        };
    };

    yield frame("Read the point cloud; the global descriptor starts at zero.", 0, -1);
    step += 1;

    for (let index = 0; index < points.length; index += 1) {
        const point = points[index] ?? [0, 0];
        yield frame(`Process point ${index} at (${(point[0] ?? 0).toFixed(2)}, ${(point[1] ?? 0).toFixed(2)}).`, 1, index);
        step += 1;

        const { hidden, features } = pointFeatures(point);
        featureRows.push(features);
        yield frame(`First layer gives a = ${formatVector(hidden)}.`, 2, index, [], [], {
            hidden: [...hidden],
        });
        step += 1;

        yield frame(`Second layer gives the per-point feature h = ${formatVector(features)}.`, 3, index, [], [], {
            hidden: [...hidden],
            features: [...features],
        });
        step += 1;

        global = elementwiseMax(global, features);
        yield frame(`Update the running maximum g = ${formatVector(global)}.`, 4, index, [], [], {
            features: [...features],
        });
        step += 1;
    }

    const reversed = [...points].reverse();
    let permuted = [0, 0, 0];
    for (const point of reversed) {
        permuted = elementwiseMax(permuted, pointFeatures(point).features);
    }
    const sameAfterPermutation = permuted.every((value, index) => Math.abs(value - (global[index] ?? 0)) < 1e-12);
    yield frame(
        `Max pooling over the reversed order gives ${formatVector(permuted)}, so the descriptor is permutation invariant.`,
        5,
        points.length,
        [],
        [],
        { permutedGlobal: [...permuted], sameAfterPermutation },
    );
    step += 1;

    const logits = linearLayer(global, W3, B3);
    yield frame(`Class scores z = ${formatVector(logits)}.`, 6, points.length, logits);
    step += 1;

    const probabilities = softmax(logits);
    yield frame(`Softmax probabilities = ${formatVector(probabilities)}.`, 7, points.length, logits, probabilities);
    step += 1;

    const predicted = probabilities[0]! >= probabilities[1]! ? 0 : 1;
    yield frame(`Done: predicted class ${predicted} with probability ${(probabilities[predicted] ?? 0).toFixed(4)}.`, 8, points.length, logits, probabilities, {
        predicted,
        logits: [...logits],
        probabilities: [...probabilities],
        allFeatures: featureRows.map((row) => [...row]),
    });
}

/** The PointNet module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A point cloud is a set, not a list, so any network that consumes it must give the same answer no matter how the points are ordered. PointNet enforces this by applying one shared perceptron to each point independently and then keeping only the coordinate-wise maximum across points. The maximum is a symmetric function, so it erases order while preserving the strongest evidence for each feature. A small classifier on top of that descriptor produces the final scores.",
        invariants: [
            "The per-point feature extractor uses the same weights for every point.",
            "The global descriptor is the coordinate-wise maximum of the per-point features.",
            "Reordering the input points leaves the global descriptor unchanged.",
        ],
        correctness:
            "For any permutation of the points, the multiset of per-point features is unchanged, and the coordinate-wise maximum of a multiset does not depend on order. The descriptor is therefore permutation invariant. The classifier is a deterministic function of that descriptor, so the predicted probabilities are invariant as well. Max pooling also makes the descriptor depend only on the point that maximizes each feature, which is the source of PointNet's robustness to adding irrelevant points.",
        complexityRationale:
            "Each point is pushed through two small dense layers, which costs O(d * f) per point, so the full cloud costs O(n * d * f). The global descriptor needs O(f) storage and the per-point features need O(n * f). Every frame copies the current feature vectors, so the recorded frames add a constant factor.",
        uses: [
            "3D object classification from LiDAR or depth scans",
            "Point cloud semantic segmentation",
            "Permutation-invariant set encoders in other domains",
        ],
        references: [
            "Qi et al., PointNet: Deep Learning on Point Sets for 3D Classification and Segmentation, CVPR 2017",
            "Zaheer et al., Deep Sets, NeurIPS 2017",
        ],
        workedExample:
            "Take three points and a one-dimensional shared feature that outputs 0.2, 0.7, and 0.4. The maximum is 0.7 regardless of the order in which the points arrive. If a fourth point with feature 0.1 is appended, the descriptor is still 0.7, showing that irrelevant points cannot lower the pooled evidence.",
    },
    id: "pointnet",
    name: "PointNet",
    category: "ml-ai",
    complexity: { time: "O(n * d * f)", space: "O(n * f)" },
    defaultInput: {
        points: [
            [0.2, 0.1],
            [0.8, 0.7],
            [-0.5, 0.4],
            [0.1, -0.6],
            [-0.7, -0.3],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the point cloud P with n points",
        "for each point p in P",
        "compute first-layer features a = relu(W1 p + b1)",
        "compute per-point features h = relu(W2 a + b2)",
        "update the global descriptor g = max(g, h) elementwise",
        "the maximum is symmetric, so g does not depend on point order",
        "compute class scores z = W3 g + b3",
        "convert the scores to probabilities with softmax",
        "done: report the predicted class",
    ],
};

export default module;
