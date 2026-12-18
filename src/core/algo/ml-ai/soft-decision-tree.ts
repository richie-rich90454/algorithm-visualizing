/**
 * soft-decision-tree.ts - Soft Decision Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A soft decision tree replaces CART's hard yes-or-no splits with smooth
 * sigmoid gates. At each internal node the gate
 *
 *     g = sigmoid((w . x + b) / tau)
 *
 * is the probability of routing an example to the left child, and 1 - g is the
 * probability of routing it right. A leaf holds a softmax distribution over
 * classes, so the tree's prediction is a mixture of leaf distributions weighted
 * by the product of gates along each path. Because every operation is
 * differentiable, all gate weights, biases, and leaf logits are trained at once
 * by gradient descent on the cross-entropy loss. The temperature tau starts
 * soft and is annealed so the gates sharpen into near-binary decisions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * n * nodes * classes) for n examples
 *   Space: O(nodes * (features + classes))
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each tree node is a circle; internal nodes show their gate at the data
 *     mean and leaves show their class distribution.
 *   - Edges are the left and right routes from a gate to its children.
 *   - One frame per training phase; meta carries the full parameters so the
 *     forward pass can be checked independently.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Params {
    w: number[][];
    b: number[];
    theta: number[][];
}

interface Grads {
    dw: number[][];
    db: number[];
    dtheta: number[][];
}

const LEAF_PATHS: Array<Array<[number, boolean]>> = [
    [
        [0, true],
        [1, true],
    ],
    [
        [0, true],
        [1, false],
    ],
    [
        [0, false],
        [2, true],
    ],
    [
        [0, false],
        [2, false],
    ],
];

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Numerically stable logistic function. */
function sigmoid(z: number): number {
    if (z >= 0) {
        const e = Math.exp(-z);
        return 1 / (1 + e);
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Softmax of a small logit vector. */
function softmax(logits: number[]): number[] {
    const max = Math.max(...logits);
    const exps = logits.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

/** Gate value and leaf path probabilities for one example. */
function forward(params: Params, x: Point, tau: number) {
    const gates = params.w.map((weights, node) => {
        const z = (weights[0] ?? 0) * x[0] + (weights[1] ?? 0) * x[1] + (params.b[node] ?? 0);
        return sigmoid(z / tau);
    });
    const g0 = gates[0] ?? 0.5;
    const g1 = gates[1] ?? 0.5;
    const g2 = gates[2] ?? 0.5;
    const paths = [g0 * g1, g0 * (1 - g1), (1 - g0) * g2, (1 - g0) * (1 - g2)];
    const leafProbs = params.theta.map((logits) => softmax(logits));
    const classes = leafProbs[0]?.length ?? 2;
    const prediction = new Array<number>(classes).fill(0);
    for (let leaf = 0; leaf < paths.length; leaf += 1) {
        const path = paths[leaf] ?? 0;
        const probs = leafProbs[leaf] ?? [];
        for (let c = 0; c < classes; c += 1) {
            prediction[c] = (prediction[c] ?? 0) + path * (probs[c] ?? 0);
        }
    }
    return { gates, paths, leafProbs, prediction };
}

/** Cross-entropy loss, its gradients, and the training accuracy. */
function lossAndGrad(params: Params, points: Point[], labels: number[], tau: number) {
    const grads: Grads = {
        dw: params.w.map(() => [0, 0]),
        db: params.b.map(() => 0),
        dtheta: params.theta.map((logits) => logits.map(() => 0)),
    };
    const classes = params.theta[0]?.length ?? 2;
    let loss = 0;
    let correct = 0;
    for (let index = 0; index < points.length; index += 1) {
        const x = points[index] ?? [0, 0];
        const label = labels[index] ?? 0;
        const { gates, paths, leafProbs, prediction } = forward(params, x, tau);
        const py = Math.max(1e-12, prediction[label] ?? 0);
        loss -= Math.log(py);
        let best = 0;
        for (let c = 1; c < classes; c += 1) {
            if ((prediction[c] ?? 0) > (prediction[best] ?? 0)) {
                best = c;
            }
        }
        if (best === label) {
            correct += 1;
        }
        const dPrediction = prediction.map((_value, c) => (c === label ? -1 / py : 0));
        const dPath = paths.map((_path, leaf) => {
            const probs = leafProbs[leaf] ?? [];
            let sum = 0;
            for (let c = 0; c < classes; c += 1) {
                sum += (dPrediction[c] ?? 0) * (probs[c] ?? 0);
            }
            return sum;
        });
        for (let leaf = 0; leaf < paths.length; leaf += 1) {
            const probs = leafProbs[leaf] ?? [];
            const dq = probs.map((_value, c) => (dPrediction[c] ?? 0) * (paths[leaf] ?? 0));
            let weighted = 0;
            for (let c = 0; c < classes; c += 1) {
                weighted += (dq[c] ?? 0) * (probs[c] ?? 0);
            }
            for (let c = 0; c < classes; c += 1) {
                const row = grads.dtheta[leaf];
                if (row) {
                    row[c] = (row[c] ?? 0) + (probs[c] ?? 0) * ((dq[c] ?? 0) - weighted);
                }
            }
        }
        const dGate = [0, 0, 0];
        for (let leaf = 0; leaf < paths.length; leaf += 1) {
            for (const [node, goesLeft] of LEAF_PATHS[leaf] ?? []) {
                const g = gates[node] ?? 0.5;
                const contribution = (dPath[leaf] ?? 0) * (paths[leaf] ?? 0);
                dGate[node] =
                    (dGate[node] ?? 0) +
                    (goesLeft
                        ? contribution / Math.max(1e-12, g)
                        : -contribution / Math.max(1e-12, 1 - g));
            }
        }
        for (let node = 0; node < 3; node += 1) {
            const g = gates[node] ?? 0.5;
            const dz = ((dGate[node] ?? 0) * g * (1 - g)) / tau;
            const row = grads.dw[node];
            if (row) {
                row[0] = (row[0] ?? 0) + dz * x[0];
                row[1] = (row[1] ?? 0) + dz * x[1];
            }
            grads.db[node] = (grads.db[node] ?? 0) + dz;
        }
    }
    const n = Math.max(1, points.length);
    loss /= n;
    for (const row of grads.dw) {
        row[0] = (row[0] ?? 0) / n;
        row[1] = (row[1] ?? 0) / n;
    }
    grads.db = grads.db.map((value) => value / n);
    grads.dtheta = grads.dtheta.map((row) => row.map((value) => value / n));
    return { loss, grads, accuracy: correct / n };
}

/** Mean input, used to display a representative gate on each internal node. */
function meanPoint(points: Point[]): Point {
    if (points.length === 0) {
        return [0, 0];
    }
    let x = 0;
    let y = 0;
    for (const point of points) {
        x += point[0];
        y += point[1];
    }
    return [x / points.length, y / points.length];
}

/** Draw the tree: three internal gates and four leaves. */
function makeEntities(params: Params, tau: number, active: number, done: boolean): VisualEntity[] {
    const probe = forward(params, [0.5, 0.5], tau);
    const entities: VisualEntity[] = [];
    for (let node = 0; node < 3; node += 1) {
        let state: EntityState = "visited";
        if (done) {
            state = "sorted";
        } else if (node === active) {
            state = "active";
        }
        entities.push({
            id: `node-${node}`,
            type: "node",
            label: `g=${(probe.gates[node] ?? 0).toFixed(2)}`,
            value: probe.gates[node] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index: node,
                depth: 0,
                parentId: node === 0 ? "" : node === 1 ? "node-0" : "node-0",
                isLeaf: false,
                gate: probe.gates[node] ?? 0,
                w0: params.w[node]?.[0] ?? 0,
                w1: params.w[node]?.[1] ?? 0,
                bias: params.b[node] ?? 0,
            },
        });
    }
    for (let leaf = 0; leaf < 4; leaf += 1) {
        const probs = softmax(params.theta[leaf] ?? [0, 0]);
        const node = 3 + leaf;
        let state: EntityState = "sorted";
        if (!done && node === active) {
            state = "active";
        }
        entities.push({
            id: `node-${node}`,
            type: "node",
            label: `[${probs.map((value) => value.toFixed(2)).join(", ")}]`,
            value: probe.paths[leaf] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index: node,
                depth: 2,
                parentId: leaf < 2 ? "node-1" : "node-2",
                isLeaf: true,
                pathProbability: probe.paths[leaf] ?? 0,
                class0: probs[0] ?? 0,
                class1: probs[1] ?? 0,
            },
        });
    }
    return entities;
}

/** Parent-to-child edges for the full tree. */
function makeEdges(): VisualEdge[] {
    const pairs: Array<[number, number, string]> = [
        [0, 1, "left"],
        [0, 2, "right"],
        [1, 3, "left"],
        [1, 4, "right"],
        [2, 5, "left"],
        [2, 6, "right"],
    ];
    return pairs.map(([source, target, label]) => ({
        id: `edge-${source}-${target}`,
        sourceId: `node-${source}`,
        targetId: `node-${target}`,
        label,
        state: "visited",
        directed: true,
    }));
}

/** Deep-copy the parameters so frames never share mutable state. */
function cloneParams(params: Params): Params {
    return {
        w: params.w.map((row) => row.slice()),
        b: params.b.slice(),
        theta: params.theta.map((row) => row.slice()),
    };
}

/** The soft decision tree generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: Point[];
            labels?: number[];
            epochs?: number;
            learningRate?: number;
            seed?: number;
        } | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
    ];
    const labels: number[] = task.labels ?? [0, 1, 1, 0];
    const epochs = Math.max(1, Math.min(200, Math.floor(Number(task.epochs ?? 40)) || 40));
    const learningRate = Math.max(0.001, Number(task.learningRate ?? 0.5) || 0.5);
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);

    const params: Params = {
        w: [0, 1, 2].map(() => [(rng() * 2 - 1) * 0.5, (rng() * 2 - 1) * 0.5]),
        b: [0, 0, 0],
        theta: [0, 1, 2, 3].map(() => [0, 0]),
    };

    let step = 0;
    const frame = (
        description: string,
        line: number,
        tau: number,
        active: number,
        done: boolean,
        loss: number,
        accuracy: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(params, tau, active, done),
        edges: makeEdges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            epoch: extra["epoch"] ?? 0,
            tau,
            loss,
            accuracy,
            params: cloneParams(params) as unknown as VisualFrame["meta"][string],
            ...extra,
        },
    });

    const mean = meanPoint(points);
    let tau = 1;
    let current = lossAndGrad(params, points, labels, tau);

    yield frame(
        `Initialized ${params.w.length} gates and 4 leaves from seed ${seed}; mean input (${mean[0].toFixed(2)}, ${mean[1].toFixed(2)}).`,
        0,
        tau,
        -1,
        false,
        current.loss,
        current.accuracy,
        { epoch: 0 },
    );
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        current = lossAndGrad(params, points, labels, tau);
        if (epoch === 0) {
            yield frame(
                `Begin epoch 1 over ${points.length} examples.`,
                1,
                tau,
                -1,
                false,
                current.loss,
                current.accuracy,
                { epoch },
            );
            step += 1;
            yield frame(
                `Routed ${points.length} examples through the sigmoid gates at temperature ${tau.toFixed(2)}.`,
                2,
                tau,
                0,
                false,
                current.loss,
                current.accuracy,
                { epoch },
            );
            step += 1;
            const probe = forward(params, points[0] ?? [0, 0], tau);
            yield frame(
                `Example (${(points[0] ?? [0, 0])[0]}, ${(points[0] ?? [0, 0])[1]}) reaches the leaves with weights ${probe.paths.map((value) => value.toFixed(2)).join(", ")}.`,
                3,
                tau,
                -1,
                false,
                current.loss,
                current.accuracy,
                { epoch, paths: probe.paths, prediction: probe.prediction },
            );
            step += 1;
            yield frame(
                `Cross-entropy loss over the batch is ${current.loss.toFixed(4)}.`,
                4,
                tau,
                -1,
                false,
                current.loss,
                current.accuracy,
                { epoch },
            );
            step += 1;

            for (let node = 0; node < 3; node += 1) {
                const row = params.w[node];
                const gradRow = current.grads.dw[node];
                if (row && gradRow) {
                    row[0] = (row[0] ?? 0) - learningRate * (gradRow[0] ?? 0);
                    row[1] = (row[1] ?? 0) - learningRate * (gradRow[1] ?? 0);
                }
                params.b[node] =
                    (params.b[node] ?? 0) - learningRate * (current.grads.db[node] ?? 0);
            }
            const afterGate = lossAndGrad(params, points, labels, tau);
            yield frame(
                `Updated the gate weights and biases by gradient descent.`,
                5,
                tau,
                1,
                false,
                afterGate.loss,
                afterGate.accuracy,
                { epoch },
            );
            step += 1;

            for (let leaf = 0; leaf < 4; leaf += 1) {
                const row = params.theta[leaf];
                const gradRow = current.grads.dtheta[leaf];
                if (row && gradRow) {
                    row[0] = (row[0] ?? 0) - learningRate * (gradRow[0] ?? 0);
                    row[1] = (row[1] ?? 0) - learningRate * (gradRow[1] ?? 0);
                }
            }
            const afterLeaf = lossAndGrad(params, points, labels, tau);
            yield frame(
                `Updated the four leaf logits.`,
                6,
                tau,
                3,
                false,
                afterLeaf.loss,
                afterLeaf.accuracy,
                { epoch },
            );
            step += 1;
        } else {
            for (let node = 0; node < 3; node += 1) {
                const row = params.w[node];
                const gradRow = current.grads.dw[node];
                if (row && gradRow) {
                    row[0] = (row[0] ?? 0) - learningRate * (gradRow[0] ?? 0);
                    row[1] = (row[1] ?? 0) - learningRate * (gradRow[1] ?? 0);
                }
                params.b[node] =
                    (params.b[node] ?? 0) - learningRate * (current.grads.db[node] ?? 0);
            }
            for (let leaf = 0; leaf < 4; leaf += 1) {
                const row = params.theta[leaf];
                const gradRow = current.grads.dtheta[leaf];
                if (row && gradRow) {
                    row[0] = (row[0] ?? 0) - learningRate * (gradRow[0] ?? 0);
                    row[1] = (row[1] ?? 0) - learningRate * (gradRow[1] ?? 0);
                }
            }
        }

        tau = Math.max(0.5, 1 - epoch * 0.02);
        const after = lossAndGrad(params, points, labels, tau);
        yield frame(
            `Epoch ${epoch + 1}: loss ${after.loss.toFixed(4)}, accuracy ${(after.accuracy * 100).toFixed(0)}%, temperature ${tau.toFixed(2)}.`,
            7,
            tau,
            -1,
            false,
            after.loss,
            after.accuracy,
            { epoch: epoch + 1 },
        );
        step += 1;
    }

    const final = lossAndGrad(params, points, labels, tau);
    yield frame(
        `Done: ${final.accuracy === 1 ? "all" : `${(final.accuracy * 100).toFixed(0)}% of`} ${points.length} examples classified correctly with loss ${final.loss.toFixed(4)}.`,
        8,
        tau,
        -1,
        true,
        final.loss,
        final.accuracy,
        { epoch: epochs, done: true },
    );
}

/** The soft decision tree module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of committing to one yes-or-no question, let each internal node send an example left with a learned probability and right with the rest. A leaf still predicts a class distribution, but the final answer averages every leaf weighted by how likely the example was to reach it. Because the whole path is smooth, gradients can tune every gate and leaf together rather than growing the tree greedily.",
        invariants: [
            "The two child path probabilities from any gate sum to one.",
            "The four leaf path probabilities sum to one for every input.",
            "The prediction is a convex mixture of the leaf class distributions.",
            "Annealing the temperature sharpens the gates without changing their ordering.",
        ],
        correctness:
            "The forward pass is a hierarchical mixture of experts: each leaf contributes its class distribution weighted by the product of gate decisions on its path, and those path weights sum to one by induction on the tree depth. The loss is the negative log of the mixture probability of the true class, which is differentiable everywhere. The update uses the exact chain rule through the gates and the softmax leaves, so each step reduces the loss for a sufficiently small learning rate.",
        complexityRationale:
            "For each of the n examples the forward and backward passes touch every internal gate and every leaf, costing O(nodes * classes) work per epoch. Storing the tree needs one weight vector per internal node plus one distribution per leaf.",
        uses: [
            "Interpretable tabular classification with smooth decision boundaries",
            "A differentiable building block for hybrid tree and neural models",
            "Teaching the link between decision trees and mixture models",
        ],
        references: [
            "Frosst and Hinton, Distilling a Neural Network Into a Soft Decision Tree, 2017",
            "Bishop, Pattern Recognition and Machine Learning, Section 14.5 on mixtures of experts",
        ],
        workedExample:
            "On the four XOR points, a depth-two tree has three gates and four leaves. Initially every gate is near one half, so all leaves receive similar weight and the prediction is nearly uniform. Gradient descent turns the root gate into a test on one coordinate and the second-level gates into tests on the other, after which each leaf is almost pure and the XOR labels are separated.",
    },
    id: "soft-decision-tree",
    name: "Soft Decision Tree",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * nodes * classes)", space: "O(nodes * (d + classes))" },
    defaultInput: {
        points: [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
        ],
        labels: [0, 1, 1, 0],
        epochs: 40,
        learningRate: 0.5,
        seed: 7,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize the gate weights, biases, and leaf logits with a fixed seed",
        "for each training epoch",
        "compute every leaf path probability as a product of sigmoid gates",
        "mix the leaf class distributions into a prediction",
        "measure the cross-entropy loss and its gradient",
        "update the internal gate weights and biases",
        "update the leaf logits",
        "anneal the gate temperature so decisions sharpen",
        "done: report the final loss and training accuracy",
    ],
};

export default module;
