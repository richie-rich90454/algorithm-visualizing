/**
 * predictive-coding.ts - Hierarchical Predictive Coding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Predictive coding treats perception as error correction. Each layer sends a
 * prediction down to the layer below, and the mismatch becomes an error signal
 * that travels back up. Hidden activities move to reduce those errors, and
 * every weight changes using only the error at its own synapse and the
 * activity on the other side of it. No global backward pass is needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * layers * width^2)
 *   Space: O(layers * width^2) for the weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the two hidden activities at each layer and the two error
 *     vectors.
 *   - meta records the predictions, errors, and total squared error per step.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PredictiveInput {
    x?: number[];
    steps?: number;
    lr?: number;
}

function makeCells(
    h1: number[],
    h2: number[],
    e0: number[],
    e1: number[],
    active: string,
): VisualEntity[] {
    const groups: Array<[string, number[]]> = [
        ["h1", h1],
        ["h2", h2],
        ["e0", e0],
        ["e1", e1],
    ];
    const cells: VisualEntity[] = [];
    for (const [group, values] of groups) {
        values.forEach((value, index) => {
            cells.push({
                id: `${group}-${index}`,
                type: "cell" as const,
                label: `${group}[${index}]=${value.toFixed(3)}`,
                value,
                state: (group === active || active === "all" ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { group, index, value },
            });
        });
    }
    return cells;
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) =>
        row.reduce((acc, value, index) => acc + value * (vector[index] ?? 0), 0),
    );
}

/** Keep an activity or weight finite under extreme inputs. */
function finiteParam(value: number, limit = 1e3): number {
    return Number.isFinite(value) ? Math.max(-limit, Math.min(limit, value)) : 0;
}

function transposeMatVec(matrix: number[][], vector: number[]): number[] {
    const width = matrix[0]?.length ?? 0;
    return Array.from({ length: width }, (_value, column) =>
        matrix.reduce((acc, row, index) => acc + (row[column] ?? 0) * (vector[index] ?? 0), 0),
    );
}

/** The predictive coding generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PredictiveInput | null) ?? {};
    const x =
        Array.isArray(task.x) && task.x.length >= 2
            ? [Number(task.x[0]) || 0, Number(task.x[1]) || 0]
            : [1, -0.5];
    const steps = Math.max(
        1,
        Math.min(12, typeof task.steps === "number" ? Math.floor(task.steps) : 8),
    );
    const lr = typeof task.lr === "number" && task.lr > 0 && task.lr <= 0.5 ? task.lr : 0.05;

    const w1: number[][] = [
        [0.5, -0.3],
        [0.2, 0.6],
    ];
    const b1 = [0.1, -0.1];
    const w2: number[][] = [
        [0.4, 0.1],
        [-0.2, 0.5],
    ];
    const b2 = [0.05, 0];

    let h1 = [0.5, 0.5];
    let h2 = [0.2, 0.2];

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(h1, h2, [0, 0], [0, 0], "all"),
        edges: [],
        description: `Initialized a two-layer predictive coding network with lr ${lr} and input [${x.join(", ")}].`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { h1: [...h1], h2: [...h2], steps, lr, x },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(h1, h2, [0, 0], [0, 0], "all"),
        edges: [],
        description: `Clamped the input [${x.join(", ")}] at the bottom layer.`,
        codeLineNumber: 1,
        layout: "matrix",
        meta: { x, h1: [...h1], h2: [...h2] },
    };
    step += 1;

    let energy = 0;
    for (let t = 0; t < steps; t += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, [0, 0], [0, 0], "all"),
            edges: [],
            description: `Inference step ${t + 1} of ${steps}: predict down, then send errors up.`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: { step: t + 1, steps, h1: [...h1], h2: [...h2] },
        };
        step += 1;

        const prediction0 = matVec(w1, h1).map((value, index) => value + (b1[index] ?? 0));
        const e0 = x.map((value, index) => value - (prediction0[index] ?? 0));

        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, e0, [0, 0], "e0"),
            edges: [],
            description: `Bottom error e0 = x - W1 h1 - b1 = [${e0.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: {
                prediction0: prediction0.map((value) => Number(value.toFixed(6))),
                e0: e0.map((value) => Number(value.toFixed(6))),
            },
        };
        step += 1;

        const prediction1 = matVec(w2, h2).map((value, index) => value + (b2[index] ?? 0));
        const e1 = h1.map((value, index) => value - (prediction1[index] ?? 0));

        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, e0, e1, "e1"),
            edges: [],
            description: `Top error e1 = h1 - W2 h2 - b2 = [${e1.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: {
                prediction1: prediction1.map((value) => Number(value.toFixed(6))),
                e1: e1.map((value) => Number(value.toFixed(6))),
            },
        };
        step += 1;

        const h1Before = [...h1];
        const h2Before = [...h2];
        const drive1 = transposeMatVec(w1, e0);
        h1 = h1.map((value, index) =>
            finiteParam(value + lr * ((drive1[index] ?? 0) - (e1[index] ?? 0))),
        );
        const drive2 = transposeMatVec(w2, e1);
        h2 = h2.map((value, index) => finiteParam(value + lr * (drive2[index] ?? 0)));

        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, e0, e1, "h1"),
            edges: [],
            description: `Moved hidden activities along the negative error gradient: h1 = [${h1.map((value) => value.toFixed(3)).join(", ")}], h2 = [${h2.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { h1Before, h2Before, h1: [...h1], h2: [...h2], lr },
        };
        step += 1;

        for (let i = 0; i < w1.length; i += 1) {
            b1[i] = finiteParam((b1[i] ?? 0) + lr * (e0[i] ?? 0));
            for (let j = 0; j < (w1[i]?.length ?? 0); j += 1) {
                w1[i]![j] = finiteParam((w1[i]?.[j] ?? 0) + lr * (e0[i] ?? 0) * (h1Before[j] ?? 0));
            }
        }
        for (let j = 0; j < w2.length; j += 1) {
            b2[j] = finiteParam((b2[j] ?? 0) + lr * (e1[j] ?? 0));
            for (let k = 0; k < (w2[j]?.length ?? 0); k += 1) {
                w2[j]![k] = finiteParam((w2[j]?.[k] ?? 0) + lr * (e1[j] ?? 0) * (h2Before[k] ?? 0));
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, e0, e1, "all"),
            edges: [],
            description: `Updated every weight by lr times its local error times the presynaptic activity.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: {
                w1: w1.map((row) => row.map((value) => Number(value.toFixed(6)))),
                w2: w2.map((row) => row.map((value) => Number(value.toFixed(6)))),
                b1: b1.map((value) => Number(value.toFixed(6))),
                b2: b2.map((value) => Number(value.toFixed(6))),
            },
        };
        step += 1;

        energy =
            0.5 *
            (e0.reduce((acc, value) => acc + value * value, 0) +
                e1.reduce((acc, value) => acc + value * value, 0));

        yield {
            stepNumber: step,
            entities: makeCells(h1, h2, e0, e1, "all"),
            edges: [],
            description: `Total squared prediction error after step ${t + 1}: ${energy.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { energy, step: t + 1 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(h1, h2, [0, 0], [0, 0], "all"),
        edges: [],
        description: `Finished ${steps} steps with final energy ${energy.toFixed(6)}; h1 = [${h1.map((value) => value.toFixed(3)).join(", ")}].`,
        codeLineNumber: 4,
        layout: "matrix",
        meta: { h1: [...h1], h2: [...h2], energy, steps },
    };
}

/** The predictive coding module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of sending activations forward and gradients backward, predictive coding lets each layer guess what the layer below should be doing. The guess flows down, the difference flows up, and each unit adjusts using only the error it can see. Repeating this relaxation makes the network settle into an explanation of the input, and the weights slowly learn better predictions.",
        invariants: [
            "Every error is the actual activity minus the top-down prediction.",
            "Hidden activities change opposite to the gradient of the summed squared error.",
            "Each weight change uses only the local error and the activity across that synapse.",
        ],
        correctness:
            "The total energy is half the sum of squared errors at both layers. Differentiating it with respect to h1 gives -W1 transpose e0 + e1, and with respect to h2 gives -W2 transpose e1, so the activity updates are exact gradient steps. Differentiating with respect to a weight gives the product of its error and the presynaptic activity, so the weight updates are gradient steps too. Every update therefore reduces the energy for a small enough learning rate.",
        complexityRationale:
            "Each step performs matrix-vector products and rank-one weight updates over two layers of width two, which is constant work per layer pair. Across steps the cost is linear in the number of steps and quadratic in layer width, and the weights dominate storage.",
        uses: [
            "Biologically plausible models of cortical inference",
            "Energy-based representation learning without global backpropagation",
            "A teaching example for local learning rules",
        ],
        references: [
            "Rao and Ballard, Predictive Coding in the Visual Cortex, Nature Neuroscience 1999",
            "Friston, The Free-Energy Principle: A Unified Brain Theory?, Nature Reviews Neuroscience 2010",
        ],
        workedExample:
            "With input [1, -0.5], the bottom layer initially predicts [0.2, 0.4], so e0 is [0.8, -0.9]. The top layer predicts h1 as [0.28, 0.04], so e1 is [0.22, 0.46]. The activity update pushes h1 toward the bottom drive minus e1, and the weight update then strengthens the synapses that would have reduced those errors.",
    },
    id: "predictive-coding",
    name: "Predictive Coding",
    category: "ml-ai",
    complexity: { time: "O(steps * layers * width^2)", space: "O(layers * width^2)" },
    defaultInput: { x: [1, -0.5], steps: 8, lr: 0.05 },
    visualType: "matrix",
    run,
    pseudocode: [
        "initialize the weights and the hidden activities",
        "clamp the input vector at the bottom layer",
        "for each inference step compute the bottom and top prediction errors",
        "update hidden activities and weights along the error gradient",
        "record the total squared error; done: report final activities and errors",
    ],
};

export default module;
