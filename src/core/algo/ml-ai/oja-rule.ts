/**
 * oja-rule.ts - Oja's Rule for Online Principal Component Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Oja's rule is a Hebbian learning rule with a decay term. For an input x and
 * weight vector w it computes the projection y = w . x and updates
 * w <- w + lr * y * (x - y * w). The term y * x grows the weights along the
 * direction of the data, while -y^2 * w keeps the norm bounded. After many
 * samples the unit vector w converges to the dominant eigenvector of the input
 * covariance, so a single linear neuron learns the first principal component
 * without ever forming the covariance matrix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * samples * d) for d-dimensional inputs
 *   Space: O(d) for the weight vector plus the drawn trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The weight vector is drawn as a point in the plane; its history is a path.
 *   - The current point is highlighted and the projected value y is reported.
 *   - meta carries the weights, their norm, and the Rayleigh quotient.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface OjaInput {
    samples?: number[][];
    start?: number[];
    lr?: number;
    epochs?: number;
}

/** Euclidean norm of a short vector. */
function norm(v: number[]): number {
    return Math.sqrt(v.reduce((acc, value) => acc + value * value, 0));
}

/** Scale a vector to unit length, leaving a zero vector untouched. */
function normalize(v: number[]): number[] {
    const n = norm(v);
    return n > 0 ? v.map((value) => value / n) : v.slice();
}

/** Build the trajectory nodes and the edges that connect consecutive ones. */
function makePath(
    path: number[][],
    state: EntityState,
    label: string,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = path.map((point, index) => ({
        id: `w-${index}`,
        type: "node" as const,
        label: index === path.length - 1 ? label : String(index),
        value: [point[0] ?? 0, point[1] ?? 0],
        state: index === path.length - 1 ? state : "visited",
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, w0: point[0] ?? 0, w1: point[1] ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (let index = 1; index < path.length; index += 1) {
        edges.push({
            id: `edge-${index}`,
            sourceId: `w-${index - 1}`,
            targetId: `w-${index}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** The Oja rule generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OjaInput | null) ?? {};
    const samples =
        Array.isArray(task.samples) && task.samples.length > 0
            ? task.samples
                  .filter((row) => Array.isArray(row) && row.length >= 2)
                  .map((row) => [Number(row[0]) || 0, Number(row[1]) || 0])
            : [
                  [3, 1],
                  [2, 1.5],
                  [4, 2.5],
                  [1, 0.5],
              ];
    const lr = typeof task.lr === "number" && task.lr > 0 ? task.lr : 0.1;
    const epochs = Math.max(1, Math.floor(typeof task.epochs === "number" ? task.epochs : 8));
    let w = normalize(
        Array.isArray(task.start) && task.start.length >= 2 ? [task.start[0] ?? 0, task.start[1] ?? 0] : [0.6, 0.8],
    );

    let c00 = 0;
    let c01 = 0;
    let c11 = 0;
    for (const x of samples) {
        c00 += (x[0] ?? 0) * (x[0] ?? 0);
        c01 += (x[0] ?? 0) * (x[1] ?? 0);
        c11 += (x[1] ?? 0) * (x[1] ?? 0);
    }
    const denom = Math.max(1, samples.length);
    const rayleigh = (): number => {
        const w0 = w[0] ?? 0;
        const w1 = w[1] ?? 0;
        return ((w0 * w0 * c00 + 2 * w0 * w1 * c01 + w1 * w1 * c11) / denom);
    };

    const path: number[][] = [w.slice()];
    let step = 0;
    const initial = makePath(path, "active", "start");
    yield {
        stepNumber: step,
        entities: initial.entities,
        edges: initial.edges,
        description: `Start with unit weights w = (${(w[0] ?? 0).toFixed(3)}, ${(w[1] ?? 0).toFixed(3)}) and learning rate ${lr}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0: w[0], w1: w[1], norm: norm(w), y: 0, epoch: 0, sample: -1, rayleigh: rayleigh() },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        const startView = makePath(path, "comparing", `epoch ${epoch + 1}`);
        yield {
            stepNumber: step,
            entities: startView.entities,
            edges: startView.edges,
            description: `Epoch ${epoch + 1}: sweep the samples and update the weights.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { w0: w[0], w1: w[1], norm: norm(w), y: 0, epoch: epoch + 1, sample: -1, rayleigh: rayleigh() },
        };
        step += 1;

        for (let s = 0; s < samples.length; s += 1) {
            const x = samples[s] ?? [0, 0];
            const y = (w[0] ?? 0) * (x[0] ?? 0) + (w[1] ?? 0) * (x[1] ?? 0);
            const computeView = makePath(path, "comparing", `y=${y.toFixed(3)}`);
            yield {
                stepNumber: step,
                entities: computeView.entities,
                edges: computeView.edges,
                description: `Project sample (${(x[0] ?? 0).toFixed(2)}, ${(x[1] ?? 0).toFixed(2)}) onto w to get y = ${y.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    w0: w[0],
                    w1: w[1],
                    norm: norm(w),
                    y,
                    epoch: epoch + 1,
                    sample: s + 1,
                    rayleigh: rayleigh(),
                },
            };
            step += 1;

            w = [0, 1].map((d) => {
                const wd = w[d] ?? 0;
                const xd = x[d] ?? 0;
                return wd + lr * y * (xd - y * wd);
            });
            path.push(w.slice());
            const updateView = makePath(path, "active", `y=${y.toFixed(3)}`);
            yield {
                stepNumber: step,
                entities: updateView.entities,
                edges: updateView.edges,
                description: `Update w to (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}) using the Hebbian term minus the decay.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    w0: w[0],
                    w1: w[1],
                    norm: norm(w),
                    y,
                    epoch: epoch + 1,
                    sample: s + 1,
                    rayleigh: rayleigh(),
                },
            };
            step += 1;
        }

        w = normalize(w);
        path.push(w.slice());
        const endView = makePath(path, "highlight", "unit");
        yield {
            stepNumber: step,
            entities: endView.entities,
            edges: endView.edges,
            description: `Renormalize w to unit length; the Rayleigh quotient is ${rayleigh().toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                w0: w[0],
                w1: w[1],
                norm: norm(w),
                y: 0,
                epoch: epoch + 1,
                sample: samples.length,
                rayleigh: rayleigh(),
            },
        };
        step += 1;
    }

    const finalView = makePath(path, "sorted", "final");
    yield {
        stepNumber: step,
        entities: finalView.entities,
        edges: finalView.edges,
        description: `Finished: w = (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}) with Rayleigh quotient ${rayleigh().toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            w0: w[0],
            w1: w[1],
            norm: norm(w),
            y: 0,
            epoch: epochs,
            sample: samples.length,
            rayleigh: rayleigh(),
            converged: true,
        },
    };
}

/** The Oja rule module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single linear neuron sees one input at a time and wants to point in the direction where the data varies most. The Hebbian part y times x pushes the weight toward each input in proportion to its projection, while the decay y squared times w pulls it back toward unit length. The balance of those two forces leaves the weight aligned with the leading eigenvector of the covariance.",
        invariants: [
            "The weight vector is renormalized to unit length at the end of every epoch.",
            "The projection y equals the dot product of the current weight and the current sample.",
            "The Rayleigh quotient w transpose C w never exceeds the largest eigenvalue of the covariance.",
        ],
        correctness:
            "Taking expectations over the data distribution, the update is the gradient ascent step on the objective half of the expected squared projection minus a quarter of the squared norm penalty. At a stationary point the expected update is zero, which gives C w = lambda w with lambda equal to w transpose C w. The only stable unit-norm fixed point is the eigenvector with the largest eigenvalue, so the iterates converge there whenever the learning rate is small.",
        complexityRationale:
            "Each sample costs one dot product and one vector update in d dimensions, so an epoch is O(samples * d) and the full run is O(epochs * samples * d). The weight vector and the drawn path are the only stored state.",
        uses: [
            "Online principal component extraction in streaming data",
            "Competitive and Hebbian models of early visual processing",
            "A building block for subspace tracking and adaptive filtering",
        ],
        references: [
            "Oja, Simplified Neuron Model as a Principal Component Analyzer, Journal of Mathematical Biology, 1982",
            "Hertz, Krogh, and Palmer, Introduction to the Theory of Neural Computation, 1991",
        ],
        workedExample:
            "For the samples (3,1), (2,1.5), (4,2.5), and (1,0.5) the covariance is dominated by the direction (2,1). Starting from (0.6,0.8), each update rotates the weight toward that direction; after a few epochs the weight is nearly parallel to (2,1) and its Rayleigh quotient approaches the largest eigenvalue.",
    },
    id: "oja-rule",
    name: "Oja's Rule",
    category: "ml-ai",
    complexity: { time: "O(epochs * samples * d)", space: "O(d)" },
    defaultInput: {
        samples: [
            [3, 1],
            [2, 1.5],
            [4, 2.5],
            [1, 0.5],
        ],
        start: [0.6, 0.8],
        lr: 0.1,
        epochs: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the weight vector w to unit length and choose a learning rate",
        "for each epoch",
        "for each sample x: compute the projection y = w . x",
        "update w = w + lr * y * (x - y * w)",
        "renormalize w to unit length and record it",
        "done: report w and its Rayleigh quotient",
    ],
};

export default module;
