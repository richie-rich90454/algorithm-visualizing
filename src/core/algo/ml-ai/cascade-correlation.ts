/**
 * cascade-correlation.ts - Cascade Correlation Constructive Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cascade correlation grows a network instead of training a fixed one. It
 * starts with the inputs wired straight to the output and trains those
 * weights. When the error stalls, it adds one hidden unit, trains that unit to
 * correlate with the remaining residual, freezes it, and connects it to the
 * output. The output is then retrained with the enlarged feature set. Each new
 * hidden unit sees the inputs and is trained against the residual left by the
 * earlier units, so the network deepens without retraining frozen input weights.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(units * epochs * n d)
 *   Space: O(units squared + units d)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Inputs sit at the leaves, hidden units in the middle, the output on top.
 *   - Frozen hidden units are green; the unit being trained is yellow.
 *   - Edges carry the current weight as their label.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HiddenUnit {
    u: number[];
    w: number;
    frozen: boolean;
}

interface Network {
    outW: number[];
    outB: number;
    hidden: HiddenUnit[];
}

const DATA_X: number[][] = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
];
const DATA_Y: number[] = [0, 1, 1, 0];

function hiddenValue(u: number[], x: number[]): number {
    return Math.tanh((u[0] ?? 0) * (x[0] ?? 0) + (u[1] ?? 0) * (x[1] ?? 0) + (u[2] ?? 0));
}

function predict(net: Network, x: number[]): number {
    let value = net.outB + (net.outW[0] ?? 0) * (x[0] ?? 0) + (net.outW[1] ?? 0) * (x[1] ?? 0);
    for (const unit of net.hidden) value += unit.w * hiddenValue(unit.u, x);
    return value;
}

function mse(net: Network): number {
    return (
        DATA_X.reduce((sum, x, i) => sum + ((DATA_Y[i] ?? 0) - predict(net, x)) ** 2, 0) /
        DATA_X.length
    );
}

function makeEntities(
    net: Network,
    activeHidden: number,
    outputState: EntityState,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    for (let i = 0; i < 2; i += 1) {
        entities.push({
            id: `input-${i}`,
            type: "node",
            label: `x${i}`,
            value: i,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: 2, layer: "input", index: i },
        });
    }
    net.hidden.forEach((unit, h) => {
        entities.push({
            id: `hidden-${h}`,
            type: "node",
            label: `h${h}`,
            value: h,
            state: unit.frozen ? "sorted" : h === activeHidden ? "comparing" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: 1, layer: "hidden", index: h, frozen: unit.frozen },
        });
    });
    entities.push({
        id: "output",
        type: "node",
        label: "y",
        value: 0,
        state: outputState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { depth: 0, layer: "output" },
    });
    for (let i = 0; i < 2; i += 1) {
        edges.push({
            id: `edge-in${i}-out`,
            sourceId: `input-${i}`,
            targetId: "output",
            label: (net.outW[i] ?? 0).toFixed(3),
            state: "path",
            directed: true,
        });
    }
    net.hidden.forEach((unit, h) => {
        for (let i = 0; i < 2; i += 1) {
            edges.push({
                id: `edge-in${i}-h${h}`,
                sourceId: `input-${i}`,
                targetId: `hidden-${h}`,
                label: (unit.u[i] ?? 0).toFixed(3),
                state: "path",
                directed: true,
            });
        }
        edges.push({
            id: `edge-h${h}-out`,
            sourceId: `hidden-${h}`,
            targetId: "output",
            label: unit.w.toFixed(3),
            state: unit.frozen ? "path" : "comparing",
            directed: true,
        });
    });
    return { entities, edges };
}

/** One output-training epoch with the least mean squares rule. */
function trainOutput(net: Network, lr: number): void {
    for (let i = 0; i < DATA_X.length; i += 1) {
        const x = DATA_X[i] ?? [0, 0];
        const error = (DATA_Y[i] ?? 0) - predict(net, x);
        net.outB += lr * error;
        net.outW[0] = (net.outW[0] ?? 0) + lr * error * (x[0] ?? 0);
        net.outW[1] = (net.outW[1] ?? 0) + lr * error * (x[1] ?? 0);
        for (const unit of net.hidden) unit.w += lr * error * hiddenValue(unit.u, x);
    }
}

/** One ascent step that raises the covariance between a hidden unit and the residual. */
function trainHidden(net: Network, unit: HiddenUnit, lr: number): number {
    const activations = DATA_X.map((x) => hiddenValue(unit.u, x));
    const residuals = DATA_X.map((x, i) => (DATA_Y[i] ?? 0) - predict(net, x));
    const meanH = activations.reduce((a, b) => a + b, 0) / activations.length;
    const meanR = residuals.reduce((a, b) => a + b, 0) / residuals.length;
    const covariance = activations.reduce(
        (sum, h, i) => sum + (h - meanH) * ((residuals[i] ?? 0) - meanR),
        0,
    );
    const sign = covariance >= 0 ? 1 : -1;
    for (let i = 0; i < DATA_X.length; i += 1) {
        const x = DATA_X[i] ?? [0, 0];
        const h = activations[i] ?? 0;
        const r = residuals[i] ?? 0;
        const slope = (1 - h * h) * sign * (r - meanR);
        unit.u[0] = (unit.u[0] ?? 0) + lr * slope * (x[0] ?? 0);
        unit.u[1] = (unit.u[1] ?? 0) + lr * slope * (x[1] ?? 0);
        unit.u[2] = (unit.u[2] ?? 0) + lr * slope;
    }
    return covariance;
}

/** The cascade correlation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            epochs?: number;
            hiddenSteps?: number;
            maxHidden?: number;
            lr?: number;
        } | null) ?? {};
    const epochs = typeof task.epochs === "number" ? Math.max(1, Math.min(8, task.epochs)) : 6;
    const hiddenSteps =
        typeof task.hiddenSteps === "number" ? Math.max(1, Math.min(6, task.hiddenSteps)) : 4;
    const maxHidden =
        typeof task.maxHidden === "number" ? Math.max(1, Math.min(3, task.maxHidden)) : 2;
    const lr = typeof task.lr === "number" ? task.lr : 0.15;
    const net: Network = { outW: [0, 0], outB: 0, hidden: [] };

    let step = 0;
    const initial = mse(net);
    yield {
        stepNumber: step,
        entities: makeEntities(net, -1, "pivot").entities,
        edges: [],
        description: `Start with the two inputs connected directly to the output; mean squared error ${initial.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "tree",
        meta: { error: initial, hidden: 0, outW: [...net.outW], outB: net.outB, epochs: 0 },
    };
    step += 1;

    const emitEpoch = (epoch: number): VisualFrame => {
        const view = makeEntities(net, -1, "comparing");
        const frame: VisualFrame = {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description: `Output training epoch ${epoch}: weights (${net.outW[0]?.toFixed(3)}, ${net.outW[1]?.toFixed(3)}), bias ${net.outB.toFixed(3)}, error ${mse(net).toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "tree",
            meta: {
                error: mse(net),
                hidden: net.hidden.length,
                outW: [...net.outW],
                outB: net.outB,
                hiddenU: net.hidden.map((unit) => [...unit.u]),
                hiddenW: net.hidden.map((unit) => unit.w),
                epoch,
            },
        };
        step += 1;
        return frame;
    };

    for (let epoch = 1; epoch <= epochs; epoch += 1) {
        trainOutput(net, lr);
        yield emitEpoch(epoch);
    }

    yield {
        stepNumber: step,
        entities: makeEntities(net, -1, "pivot").entities,
        edges: makeEntities(net, -1, "pivot").edges,
        description: `Error is ${mse(net).toFixed(4)}; ${mse(net) < 0.05 ? "small enough to stop" : "add a hidden unit"}.`,
        codeLineNumber: 2,
        layout: "tree",
        meta: { error: mse(net), hidden: net.hidden.length, outW: [...net.outW], outB: net.outB },
    };
    step += 1;

    for (let h = 0; h < maxHidden; h += 1) {
        if (mse(net) < 0.05) break;
        const unit: HiddenUnit = { u: [0.5, -0.5, 0], w: 0, frozen: false };
        net.hidden.push(unit);
        yield {
            stepNumber: step,
            entities: makeEntities(net, h, "pivot").entities,
            edges: makeEntities(net, h, "pivot").edges,
            description: `Create hidden unit h${h} with activation tanh(u0 x0 + u1 x1 + u2).`,
            codeLineNumber: 3,
            layout: "tree",
            meta: { error: mse(net), hidden: net.hidden.length, hiddenU: [...unit.u] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(net, h, "pivot").entities,
            edges: makeEntities(net, h, "pivot").edges,
            description: `Connect h${h} to both inputs and to the output.`,
            codeLineNumber: 4,
            layout: "tree",
            meta: { error: mse(net), hidden: net.hidden.length, hiddenU: [...unit.u] },
        };
        step += 1;

        for (let s = 0; s < hiddenSteps; s += 1) {
            const covariance = trainHidden(net, unit, lr);
            yield {
                stepNumber: step,
                entities: makeEntities(net, h, "pivot").entities,
                edges: makeEntities(net, h, "pivot").edges,
                description: `Hidden step ${s + 1}: covariance with the residual ${covariance.toFixed(4)}, incoming weights (${unit.u[0]?.toFixed(3)}, ${unit.u[1]?.toFixed(3)}, ${unit.u[2]?.toFixed(3)}).`,
                codeLineNumber: 5,
                layout: "tree",
                meta: {
                    error: mse(net),
                    hidden: net.hidden.length,
                    covariance,
                    hiddenU: [...unit.u],
                },
            };
            step += 1;
        }

        unit.frozen = true;
        yield {
            stepNumber: step,
            entities: makeEntities(net, h, "pivot").entities,
            edges: makeEntities(net, h, "pivot").edges,
            description: `Freeze h${h} and connect it to the output with weight ${unit.w.toFixed(3)}.`,
            codeLineNumber: 6,
            layout: "tree",
            meta: {
                error: mse(net),
                hidden: net.hidden.length,
                hiddenU: [...unit.u],
                hiddenW: unit.w,
            },
        };
        step += 1;

        for (let epoch = 1; epoch <= epochs; epoch += 1) {
            trainOutput(net, lr);
            yield emitEpoch(epoch);
        }

        yield {
            stepNumber: step,
            entities: makeEntities(net, -1, "pivot").entities,
            edges: makeEntities(net, -1, "pivot").edges,
            description: `Retrained the output layer with h${h} in place; error is now ${mse(net).toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "tree",
            meta: {
                error: mse(net),
                hidden: net.hidden.length,
                outW: [...net.outW],
                outB: net.outB,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(net, -1, "sorted").entities,
        edges: makeEntities(net, -1, "sorted").edges,
        description: `Done: ${net.hidden.length} hidden unit(s), final error ${mse(net).toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "tree",
        meta: {
            error: mse(net),
            hidden: net.hidden.length,
            outW: [...net.outW],
            outB: net.outB,
            hiddenU: net.hidden.map((unit) => [...unit.u]),
            hiddenW: net.hidden.map((unit) => unit.w),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fixed networks must be trained end to end, and adding a layer means retraining everything. Cascade correlation flips this around: train a small network, notice what it still gets wrong, and create a hidden unit whose output tracks that leftover error. Once the unit is useful, freeze it and only train the output layer again. The network grows one unit at a time and never revisits old weights.",
        invariants: [
            "Frozen hidden units keep the same incoming weights for the rest of the run; only their weight to the output keeps training.",
            "Every hidden unit receives a connection from every input.",
            "The output weights, including each hidden unit's weight to the output, are the only parameters changed while an output-training epoch runs.",
        ],
        correctness:
            "Output training performs gradient descent on the squared error with respect to the output weights, so the error cannot increase for a small enough step. The hidden unit is trained by ascent on the covariance between its activation and the residual, which is exactly the direction that lets the output layer reduce the remaining error. Freezing preserves those learned features while the output layer adapts. Repeating the two phases monotonically enlarges the function class, which is the constructive argument behind the method.",
        complexityRationale:
            "Each output epoch evaluates n points through the current network and updates O(d * units) weights, and hidden training does the same with a few extra passes. Over units, epochs, and hidden steps this is O(units * epochs * n d) time. Storing the weight matrices and activations costs O(units squared + units d) space.",
        uses: [
            "Compact network design when the right depth is unknown",
            "Regression and classification on small tabular datasets",
            "Teaching constructive versus fixed-architecture training",
        ],
        references: [
            "Fahlman and Lebiere, The Cascade-Correlation Learning Architecture, 1990",
            "Prechelt, Investigation of the Cascade-Correlation Learning Architecture, 1997",
            "Haykin, Neural Networks: A Comprehensive Foundation, constructive networks",
        ],
        workedExample:
            "On XOR the linear output cannot fit the target, so the error stalls near 0.25. A hidden unit with weights (0.5, -0.5) splits the plane along a diagonal, and after training it correlates with the residual. Retraining the output weights with that extra feature lowers the error, and a second hidden unit reduces it further.",
    },
    id: "cascade-correlation",
    name: "Cascade Correlation",
    category: "ml-ai",
    complexity: { time: "O(units * epochs * n d)", space: "O(units squared + units d)" },
    defaultInput: { epochs: 6, hiddenSteps: 4, maxHidden: 2, lr: 0.15 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with the inputs connected directly to the output",
        "train the output weights to reduce the squared error",
        "if the error is small enough, stop",
        "otherwise create a new hidden unit",
        "connect the hidden unit to every input",
        "train the hidden unit to correlate with the remaining error",
        "freeze the hidden unit and connect it to the output",
        "retrain the output weights and repeat",
        "done: report the network and the final error",
    ],
};

export default module;
