/**
 * bcm-learning-rule.ts - Bienenstock-Cooper-Munro (BCM) Learning Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The BCM rule is a Hebbian update with a sliding threshold. A single linear
 * neuron computes y = w . x, then the threshold theta is pulled toward the
 * average squared output, theta <- theta + (y^2 - theta) / tau. The weight
 * change is proportional to y * (y - theta) * x. When the output is below the
 * threshold the weights shrink; when it is above the threshold they grow. The
 * moving threshold keeps the neuron from saturating and produces a stable
 * selectivity for inputs that drive it strongly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(samples * d) for d-dimensional inputs
 *   Space: O(d) for the weights plus the drawn trajectory
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The weight vector is drawn as a point in the plane; its history is a path.
 *   - The latest position is highlighted at every update.
 *   - meta carries the output, threshold, modification, and weight norm.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface BcmInput {
    inputs?: number[][];
    initialWeights?: number[];
    initialThreshold?: number;
    lr?: number;
    tau?: number;
}

/** Dot product of two equal-length vectors. */
function dot(w: number[], x: number[]): number {
    let sum = 0;
    for (let i = 0; i < w.length; i += 1) {
        sum += (w[i] ?? 0) * (x[i] ?? 0);
    }
    return sum;
}

/** Euclidean norm of a vector. */
function norm(w: number[]): number {
    return Math.sqrt(w.reduce((acc, value) => acc + value * value, 0));
}

/** Build the weight trajectory nodes plus connecting edges. */
function makeEntities(
    path: number[][],
    states: Map<number, EntityState>,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = path.map((point, index) => ({
        id: `w-${index}`,
        type: "node" as const,
        label: `t${index}`,
        value: [point[0] ?? 0, point[1] ?? 0],
        state: states.get(index) ?? "visited",
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { step: index, w0: point[0] ?? 0, w1: point[1] ?? 0 },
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

/** The BCM learning generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BcmInput | null) ?? {};
    const inputs =
        Array.isArray(task.inputs) && task.inputs.length > 0
            ? task.inputs
            : [
                  [1, 0.5],
                  [0.5, 1],
                  [-1, 0.2],
                  [0.2, -1],
                  [1, -1],
              ];
    const w: number[] = (task.initialWeights ?? [0.2, -0.1]).slice();
    let theta = typeof task.initialThreshold === "number" ? task.initialThreshold : 0.5;
    const lr = typeof task.lr === "number" ? task.lr : 0.05;
    const tau = typeof task.tau === "number" ? Math.max(1e-6, task.tau) : 10;

    const path: number[][] = [w.slice()];
    let step = 0;

    const initial = makeEntities(path, new Map([[0, "active" as EntityState]]));
    yield {
        stepNumber: step,
        entities: initial.entities,
        edges: initial.edges,
        description: `Starting weights (${w[0]}, ${w[1]}) with threshold ${theta}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y: 0, phi: 0, sample: -1 },
    };
    step += 1;

    for (let t = 0; t < inputs.length; t += 1) {
        const x = inputs[t] ?? [0, 0];
        const stateFor = (): Map<number, EntityState> =>
            new Map([[path.length - 1, "active" as EntityState]]);
        const view = (): ReturnType<typeof makeEntities> => makeEntities(path, stateFor());

        yield {
            stepNumber: step,
            entities: view().entities,
            edges: view().edges,
            description: `Sample ${t + 1}: input (${x[0]}, ${x[1]}).`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                w0: w[0],
                w1: w[1],
                norm: norm(w),
                theta,
                y: 0,
                phi: 0,
                sample: t,
                x0: x[0],
                x1: x[1],
            },
        };
        step += 1;

        const y = dot(w, x);
        yield {
            stepNumber: step,
            entities: view().entities,
            edges: view().edges,
            description: `Output y = w . x = ${y.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y, phi: 0, sample: t },
        };
        step += 1;

        theta = theta + (y * y - theta) / tau;
        yield {
            stepNumber: step,
            entities: view().entities,
            edges: view().edges,
            description: `Sliding threshold updated to ${theta.toFixed(4)} toward y^2 = ${(y * y).toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y, phi: 0, sample: t },
        };
        step += 1;

        const phi = y * (y - theta);
        yield {
            stepNumber: step,
            entities: view().entities,
            edges: view().edges,
            description: `Modification phi = y * (y - theta) = ${phi.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y, phi, sample: t },
        };
        step += 1;

        for (let d = 0; d < w.length; d += 1) {
            const next = (w[d] ?? 0) + lr * phi * (x[d] ?? 0);
            w[d] = Math.max(-1e6, Math.min(1e6, Number.isFinite(next) ? next : 0));
        }
        path.push(w.slice());
        const updated = makeEntities(path, new Map([[path.length - 1, "active" as EntityState]]));
        yield {
            stepNumber: step,
            entities: updated.entities,
            edges: updated.edges,
            description: `Weights updated to (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y, phi, sample: t },
        };
        step += 1;
    }

    const final = makeEntities(path, new Map([[path.length - 1, "sorted" as EntityState]]));
    yield {
        stepNumber: step,
        entities: final.entities,
        edges: final.edges,
        description: `Finished: weights (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}), threshold ${theta.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { w0: w[0], w1: w[1], norm: norm(w), theta, y: 0, phi: 0, sample: inputs.length },
    };
}

/** The BCM learning rule module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hebbian learning strengthens a connection whenever an input and an output fire together, but a purely Hebbian rule grows without bound. BCM adds a threshold that slides with the recent squared output: a neuron that has been very active raises its threshold and needs even stronger input to keep growing, while a quiet neuron lowers it. This negative feedback produces stable, selective weights.",
        invariants: [
            "The threshold moves toward the running average of the squared output and changes by a fraction 1/tau each sample.",
            "The weight update is zero exactly when the output equals the threshold.",
            "The sign of the weight change in each coordinate is the sign of phi times the sign of that input coordinate.",
        ],
        correctness:
            "For a fixed input distribution the threshold converges to the expected squared output, so the expected update is the gradient of a well-defined objective in the weights. At that fixed point the expected weight change vanishes, which is the stationarity condition of the BCM objective. Running the same recurrence with the same samples therefore reproduces the same trajectory term by term.",
        complexityRationale:
            "Each sample needs one dot product, one threshold update, and one weight update, each O(d), so the total is O(samples * d). Only the weight vector, the threshold, and the path history are stored.",
        uses: [
            "Models of activity-dependent synaptic plasticity in computational neuroscience",
            "Unsupervised feature learning for small linear neurons",
            "Studying how sliding thresholds create input selectivity",
        ],
        references: [
            "Bienenstock, Cooper, and Munro, Theory for the Development of Neuron Selectivity, Journal of Neuroscience, 1982",
            "Dayan and Abbott, Theoretical Neuroscience, MIT Press, 2001",
        ],
        workedExample:
            "With w = (0.2, -0.1), x = (1, 0.5), and theta = 0.5, the output is y = 0.15. Since y is below the threshold, phi = 0.15 * (0.15 - 0.5) = -0.0525, and with lr = 0.05 the weights move to (0.1974, -0.1026): the neuron weakens its response to this input.",
    },
    id: "bcm-learning-rule",
    name: "BCM Learning Rule",
    category: "ml-ai",
    complexity: { time: "O(samples * d)", space: "O(d)" },
    defaultInput: {
        inputs: [
            [1, 0.5],
            [0.5, 1],
            [-1, 0.2],
            [0.2, -1],
            [1, -1],
        ],
        initialWeights: [0.2, -0.1],
        initialThreshold: 0.5,
        lr: 0.05,
        tau: 10,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize weights w, threshold theta, learning rate, and time constant",
        "for each input pattern x",
        "compute the neuron output y = w . x",
        "update the sliding threshold theta = theta + (y^2 - theta) / tau",
        "compute the modification phi = y * (y - theta)",
        "update the weights w = w + lr * phi * x",
        "done: report the final weights and threshold",
    ],
};

export default module;
