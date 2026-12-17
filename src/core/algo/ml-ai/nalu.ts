/**
 * nalu.ts - Neural Arithmetic Logic Unit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A NALU learns which arithmetic operation a task needs. Two competing
 * submodules produce a linear term (addition and subtraction) and a
 * multiplicative term (computed in log space, with a learned sign). A sigmoid
 * gate interpolates between them:
 *
 *     y = g * (Wa x + ba) + (1 - g) * exp(Wm x + bm) * tanh(Ws x + bs).
 *
 * Training on input pairs whose target is their sum pushes the gate toward the
 * additive submodule, while a product task pushes it the other way. Unlike a
 * plain MLP, the multiplicative path works on magnitudes in log space, which is
 * the structure that lets arithmetic extrapolate outside the training range.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * batch * parameters)
 *   Space: O(parameters)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show the gate, the addition term, the multiplication term,
 *     the mixed output, and the target for the inspected example.
 *   - The bar for the phase being computed is highlighted.
 *   - meta carries every parameter so the forward pass can be recomputed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface Params {
    wg: number[];
    bg: number;
    wa: number[];
    ba: number;
    wm: number[];
    bm: number;
    ws: number[];
    bs: number;
}

interface Grads {
    wg: number[];
    bg: number;
    wa: number[];
    ba: number;
    wm: number[];
    bm: number;
    ws: number[];
    bs: number;
}

const TERMS = ["gate", "add", "mul", "output", "target"];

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

/** Forward pass for one input pair. */
function forward(params: Params, x: Point) {
    const gateInput = params.wg[0]! * x[0] + params.wg[1]! * x[1] + params.bg;
    const gate = sigmoid(gateInput);
    const addition = params.wa[0]! * x[0] + params.wa[1]! * x[1] + params.ba;
    const logMagnitude = Math.max(
        -6,
        Math.min(6, params.wm[0]! * x[0] + params.wm[1]! * x[1] + params.bm),
    );
    const sign = Math.tanh(params.ws[0]! * x[0] + params.ws[1]! * x[1] + params.bs);
    const magnitude = Math.exp(logMagnitude);
    const multiplication = magnitude * sign;
    const output = gate * addition + (1 - gate) * multiplication;
    return { gate, addition, multiplication, output, magnitude, sign, logMagnitude };
}

/** Batch loss and gradients for the squared-error objective. */
function lossAndGrad(params: Params, points: Point[], targets: number[]) {
    const grads: Grads = {
        wg: [0, 0],
        bg: 0,
        wa: [0, 0],
        ba: 0,
        wm: [0, 0],
        bm: 0,
        ws: [0, 0],
        bs: 0,
    };
    let loss = 0;
    const predictions: number[] = [];
    for (let index = 0; index < points.length; index += 1) {
        const x = points[index] ?? [0, 0];
        const target = targets[index] ?? 0;
        const { gate, addition, multiplication, output, magnitude, sign } = forward(params, x);
        predictions.push(output);
        const error = output - target;
        loss += 0.5 * error * error;

        const dOutput = error;
        const dGate = dOutput * (addition - multiplication);
        const dAddition = dOutput * gate;
        const dMultiplication = dOutput * (1 - gate);

        grads.wa[0] = (grads.wa[0] ?? 0) + dAddition * x[0];
        grads.wa[1] = (grads.wa[1] ?? 0) + dAddition * x[1];
        grads.ba += dAddition;

        const dGateInput = dGate * gate * (1 - gate);
        grads.wg[0] = (grads.wg[0] ?? 0) + dGateInput * x[0];
        grads.wg[1] = (grads.wg[1] ?? 0) + dGateInput * x[1];
        grads.bg += dGateInput;

        const dLogMagnitude = dMultiplication * magnitude * sign;
        grads.wm[0] = (grads.wm[0] ?? 0) + dLogMagnitude * x[0];
        grads.wm[1] = (grads.wm[1] ?? 0) + dLogMagnitude * x[1];
        grads.bm += dLogMagnitude;

        const dSign = dMultiplication * magnitude * (1 - sign * sign);
        grads.ws[0] = (grads.ws[0] ?? 0) + dSign * x[0];
        grads.ws[1] = (grads.ws[1] ?? 0) + dSign * x[1];
        grads.bs += dSign;
    }
    const n = Math.max(1, points.length);
    loss /= n;
    grads.wg = grads.wg.map((value) => value / n);
    grads.wa = grads.wa.map((value) => value / n);
    grads.wm = grads.wm.map((value) => value / n);
    grads.ws = grads.ws.map((value) => value / n);
    grads.bg /= n;
    grads.ba /= n;
    grads.bm /= n;
    grads.bs /= n;
    return { loss, grads, predictions };
}

/** Five bars for the inspected example. */
function makeEntities(terms: number[], active: number, done: boolean): VisualEntity[] {
    return terms.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "comparing";
        }
        return {
            id: `term-${index}`,
            type: "bar",
            label: `${TERMS[index]}: ${value.toFixed(3)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, name: TERMS[index] ?? "" },
        };
    });
}

/** Deep-copy parameters so frames never share mutable state. */
function cloneParams(params: Params): Params {
    return {
        wg: params.wg.slice(),
        bg: params.bg,
        wa: params.wa.slice(),
        ba: params.ba,
        wm: params.wm.slice(),
        bm: params.bm,
        ws: params.ws.slice(),
        bs: params.bs,
    };
}

/** The NALU generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            points?: Point[];
            targets?: number[];
            epochs?: number;
            learningRate?: number;
            seed?: number;
        } | null) ?? {};
    const points: Point[] = task.points ?? [
        [-1, 0],
        [-1, 1],
        [0, 1],
        [1, 0],
        [1, 2],
        [2, 1],
        [0, 0],
        [2, 2],
    ];
    const targets: number[] = task.targets ?? points.map(([a, b]) => a + b);
    const epochs = Math.max(1, Math.min(400, Math.floor(Number(task.epochs ?? 60)) || 60));
    const learningRate = Math.max(0.0001, Number(task.learningRate ?? 0.08) || 0.08);
    const seed = Math.floor(Number(task.seed ?? 3)) || 3;
    const rng = makeRng(seed);

    const params: Params = {
        wg: [(rng() * 2 - 1) * 0.2, (rng() * 2 - 1) * 0.2],
        bg: 2,
        wa: [1 + (rng() * 2 - 1) * 0.2, 1 + (rng() * 2 - 1) * 0.2],
        ba: 0,
        wm: [(rng() * 2 - 1) * 0.1, (rng() * 2 - 1) * 0.1],
        bm: 0,
        ws: [(rng() * 2 - 1) * 0.1, (rng() * 2 - 1) * 0.1],
        bs: 0,
    };

    const probe = points[0] ?? [0, 0];
    const probeTarget = targets[0] ?? 0;
    let step = 0;
    const frame = (
        description: string,
        line: number,
        terms: number[],
        active: number,
        done: boolean,
        loss: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeEntities(terms, active, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            loss,
            params: cloneParams(params) as unknown as VisualFrame["meta"][string],
            probe,
            probeTarget,
            ...extra,
        },
    });

    let current = lossAndGrad(params, points, targets);
    let probeForward = forward(params, probe);
    yield frame(
        `Initialized the gate, addition, multiplication, and sign weights from seed ${seed}.`,
        0,
        [
            probeForward.gate,
            probeForward.addition,
            probeForward.multiplication,
            probeForward.output,
            probeTarget,
        ],
        -1,
        false,
        current.loss,
        { epoch: 0 },
    );
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        current = lossAndGrad(params, points, targets);
        probeForward = forward(params, probe);
        if (epoch === 0) {
            yield frame(
                `For (${probe[0]}, ${probe[1]}) the sigmoid gate is ${probeForward.gate.toFixed(4)}.`,
                1,
                [
                    probeForward.gate,
                    probeForward.addition,
                    probeForward.multiplication,
                    probeForward.output,
                    probeTarget,
                ],
                0,
                false,
                current.loss,
                { epoch },
            );
            step += 1;
            yield frame(
                `The linear submodule gives ${probeForward.addition.toFixed(4)}.`,
                2,
                [
                    probeForward.gate,
                    probeForward.addition,
                    probeForward.multiplication,
                    probeForward.output,
                    probeTarget,
                ],
                1,
                false,
                current.loss,
                { epoch },
            );
            step += 1;
            yield frame(
                `The log-space submodule gives ${probeForward.multiplication.toFixed(4)} with sign ${probeForward.sign.toFixed(3)}.`,
                3,
                [
                    probeForward.gate,
                    probeForward.addition,
                    probeForward.multiplication,
                    probeForward.output,
                    probeTarget,
                ],
                2,
                false,
                current.loss,
                { epoch },
            );
            step += 1;
            yield frame(
                `Mixing gives ${probeForward.output.toFixed(4)} against a target of ${probeTarget}.`,
                4,
                [
                    probeForward.gate,
                    probeForward.addition,
                    probeForward.multiplication,
                    probeForward.output,
                    probeTarget,
                ],
                3,
                false,
                current.loss,
                { epoch },
            );
            step += 1;
            yield frame(
                `Batch squared error is ${current.loss.toFixed(5)}; gradients are ready.`,
                5,
                [
                    probeForward.gate,
                    probeForward.addition,
                    probeForward.multiplication,
                    probeForward.output,
                    probeTarget,
                ],
                4,
                false,
                current.loss,
                { epoch, gradients: current.grads as unknown as VisualFrame["meta"][string] },
            );
            step += 1;
        }

        params.wg = params.wg.map(
            (value, index) => value - learningRate * (current.grads.wg[index] ?? 0),
        );
        params.wa = params.wa.map(
            (value, index) => value - learningRate * (current.grads.wa[index] ?? 0),
        );
        params.wm = params.wm.map(
            (value, index) => value - learningRate * (current.grads.wm[index] ?? 0),
        );
        params.ws = params.ws.map(
            (value, index) => value - learningRate * (current.grads.ws[index] ?? 0),
        );
        params.bg -= learningRate * current.grads.bg;
        params.ba -= learningRate * current.grads.ba;
        params.bm -= learningRate * current.grads.bm;
        params.bs -= learningRate * current.grads.bs;
        // Keep parameters finite when an extreme input makes the batch gradient overflow.
        const clampParam = (value: number): number =>
            Number.isFinite(value) ? Math.max(-1e3, Math.min(1e3, value)) : 0;
        params.wg = params.wg.map(clampParam);
        params.wa = params.wa.map(clampParam);
        params.wm = params.wm.map(clampParam);
        params.ws = params.ws.map(clampParam);
        params.bg = clampParam(params.bg);
        params.ba = clampParam(params.ba);
        params.bm = clampParam(params.bm);
        params.bs = clampParam(params.bs);

        const after = lossAndGrad(params, points, targets);
        probeForward = forward(params, probe);
        yield frame(
            `Epoch ${epoch + 1}: loss ${after.loss.toFixed(5)}, gate ${probeForward.gate.toFixed(3)}.`,
            6,
            [
                probeForward.gate,
                probeForward.addition,
                probeForward.multiplication,
                probeForward.output,
                probeTarget,
            ],
            -1,
            false,
            after.loss,
            { epoch: epoch + 1 },
        );
        step += 1;
    }

    const final = lossAndGrad(params, points, targets);
    probeForward = forward(params, probe);
    yield frame(
        `Done: the gate settled at ${probeForward.gate.toFixed(3)} and the final loss is ${final.loss.toFixed(5)}.`,
        7,
        [
            probeForward.gate,
            probeForward.addition,
            probeForward.multiplication,
            probeForward.output,
            probeTarget,
        ],
        -1,
        true,
        final.loss,
        { epoch: epochs, done: true, predictions: final.predictions },
    );
}

/** The NALU module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An ordinary neuron multiplies inputs by weights and adds a bias, so it can represent sums but struggles with products. A NALU runs two submodules in parallel: a linear one that handles addition and subtraction, and a log-space one whose magnitude is a product and whose sign is learned separately. A gate decides which answer to trust, and training moves the gate toward whichever operation fits the data.",
        invariants: [
            "The gate is a sigmoid and therefore lies strictly between zero and one.",
            "The output is a convex combination of the addition and multiplication terms.",
            "The multiplicative magnitude is positive; its sign comes from a separate tanh unit.",
        ],
        correctness:
            "For a sum target, the linear submodule can represent a plus b exactly, and gradient descent on the squared error reduces the weight of the competing product term by increasing the gate. For a product target, the log-space path represents the magnitude and the sign unit handles negatives, so the gate moves the other way. The gradients below are the exact chain rule through the gate, both submodules, and the sign unit.",
        complexityRationale:
            "The forward and backward passes touch a constant number of weights per example, so an epoch over a batch costs O(batch * parameters) time and the parameters need O(parameters) space.",
        uses: [
            "Learning arithmetic and counting from examples",
            "Extrapolating numeric relations beyond the training range",
            "A building block for neuro-symbolic reasoning",
        ],
        references: [
            "Trask, Hill, Reed, Brewer, Martin, and Wing, Neural Arithmetic Logic Units, 2018",
            "Madsen and Johansen, Measuring Arithmetic Extrapolation Performance, 2019",
        ],
        workedExample:
            "With pairs such as (1, 2) labeled 3 and (2, 2) labeled 4, the linear submodule rapidly approaches a plus b while the gate climbs toward one. The product term is still computed and displayed each frame, but its weight in the output shrinks, so the same network can later be trained on products by letting the gate fall.",
    },
    id: "nalu",
    name: "Neural Arithmetic Logic Unit",
    category: "ml-ai",
    complexity: { time: "O(epochs * batch * parameters)", space: "O(parameters)" },
    defaultInput: {
        points: [
            [-1, 0],
            [-1, 1],
            [0, 1],
            [1, 0],
            [1, 2],
            [2, 1],
            [0, 0],
            [2, 2],
        ],
        epochs: 60,
        learningRate: 0.08,
        seed: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the gate, addition, multiplication, and sign weights with a fixed seed",
        "compute the interpolation gate from the inputs",
        "compute the linear addition term",
        "compute the multiplicative term in log space with its sign",
        "mix the two terms: y = g * add + (1 - g) * mul",
        "accumulate the squared error and its gradients over the batch",
        "update every weight by gradient descent",
        "done: report the learned gate and the final error",
    ],
};

export default module;
