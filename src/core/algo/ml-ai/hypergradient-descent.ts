/**
 * hypergradient-descent.ts - Hypergradient Descent for the Step Size
 *
 * Instead of hand-tuning a learning rate, hypergradient descent treats it as a
 * parameter and descends on it too. With the quadratic loss 0.5 (w - target)^2
 * the update is:
 *
 *     w    <- w - eta * g
 *     eta  <- clamp(eta + beta * g * gPrev)
 *
 * The product g * gPrev is the hypergradient: when two consecutive gradients
 * point the same way the step size grows, and when they disagree it shrinks,
 * which damps the oscillation that a fixed oversized step would produce.
 *
 * Time O(steps), space O(steps) for the recorded trajectory.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface HypergradientStep {
    step: number;
    w: number;
    gradient: number;
    eta: number;
    loss: number;
    clamped: boolean;
}

export interface HypergradientOptions {
    w0?: number;
    target?: number;
    eta0?: number;
    beta?: number;
    etaMin?: number;
    etaMax?: number;
    steps?: number;
}

/** Simulate hypergradient descent on a one-dimensional quadratic loss. */
export function hypergradientHistory(options: HypergradientOptions = {}): HypergradientStep[] {
    const target = options.target ?? 0;
    const beta = options.beta ?? 0.05;
    const etaMin = options.etaMin ?? 1e-4;
    const etaMax = options.etaMax ?? 1.5;
    const steps = Math.min(1000, Math.max(1, Math.floor(options.steps ?? 8)));

    let w = options.w0 ?? 5;
    let eta = Math.min(etaMax, Math.max(etaMin, options.eta0 ?? 0.1));
    let gPrev = w - target;
    const history: HypergradientStep[] = [
        { step: 0, w, gradient: gPrev, eta, loss: 0.5 * (w - target) ** 2, clamped: false },
    ];

    for (let s = 1; s <= steps; s += 1) {
        const g = w - target;
        w = w - eta * g;
        const raw = eta + beta * g * gPrev;
        const next = Math.min(etaMax, Math.max(etaMin, raw));
        const clamped = next !== raw;
        eta = next;
        history.push({ step: s, w, gradient: g, eta, loss: 0.5 * (w - target) ** 2, clamped });
        gPrev = g;
        if (Math.abs(w - target) < 1e-12) break;
    }
    return history;
}

/** Build the step table, revealing rows up to `visible` and highlighting one column. */
function makeCells(
    history: HypergradientStep[],
    visible: number,
    activeCol: number,
): VisualEntity[] {
    const columns = ["w", "g", "eta", "loss"];
    const entities: VisualEntity[] = [];
    history.slice(0, visible).forEach((row, r) => {
        const values = [row.w, row.gradient, row.eta, row.loss];
        columns.forEach((column, c) => {
            const state: EntityState = c === activeCol ? "comparing" : "sorted";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: `${column} ${(values[c] as number).toFixed(4)}`,
                value: values[c] as number,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HypergradientOptions | null) ?? {};
    const history = hypergradientHistory(task);
    const target = task.target ?? 0;
    const last = history[history.length - 1] as HypergradientStep;
    const first = history[0] as HypergradientStep;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(history, 1, -1),
        edges: [],
        description: `Hypergradient descent from w0 = ${first.w} with step size ${first.eta}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { target, w: first.w, eta: first.eta },
    };
    step += 1;

    for (let i = 1; i < history.length; i += 1) {
        const row = history[i] as HypergradientStep;
        const prev = history[i - 1] as HypergradientStep;

        yield {
            stepNumber: step,
            entities: makeCells(history, i, 1),
            edges: [],
            description: `Step ${row.step}: gradient ${row.gradient.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { target, step: row.step, gradient: row.gradient },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 0),
            edges: [],
            description: `Take the step: w = ${prev.w.toFixed(4)} - ${prev.eta.toFixed(4)} * ${row.gradient.toFixed(4)} = ${row.w.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { target, step: row.step, w: row.w },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 2),
            edges: [],
            description: `Adapt the step: eta = ${prev.eta.toFixed(4)} + beta * ${(row.gradient * prev.gradient).toFixed(4)} = ${row.eta.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                target,
                step: row.step,
                eta: row.eta,
                hypergradient: row.gradient * prev.gradient,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(history, i + 1, 3),
            edges: [],
            description: row.clamped
                ? `Step size clamped to the allowed range; loss ${row.loss.toFixed(6)}.`
                : `Step size within range; loss ${row.loss.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { target, step: row.step, eta: row.eta, loss: row.loss, clamped: row.clamped },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(history, history.length, -1),
        edges: [],
        description: `Done: w = ${last.w.toFixed(6)}, eta = ${last.eta.toFixed(6)}, loss ${last.loss.toExponential(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { target, finalW: last.w, finalEta: last.eta, finalLoss: last.loss },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Choosing a learning rate is itself an optimization problem. Hypergradient descent watches how the gradient changes from one step to the next: if the gradient keeps pointing the same way, the step size was probably too small and is nudged up; if it reverses, the step was too large and is nudged down. This is a cheap feedback loop that needs no line search and no validation set.",
        invariants: [
            "The step size always stays within the configured minimum and maximum.",
            "When the two most recent gradients have the same sign the step size does not decrease.",
            "The parameter update is always a descent step of size eta times the gradient.",
        ],
        correctness:
            "The hypergradient of the loss with respect to a step size applied at the previous iterate is the inner product of the current gradient with the previous gradient, which follows from differentiating through the update. Ascending it would be wrong because a larger step increases the loss when that product is positive on a convex quadratic, so the algorithm descends it, adding beta times the product to eta. The clamp keeps the iteration well defined. On a quadratic with beta zero the step size is constant and the error contracts geometrically by 1 - eta each iteration.",
        complexityRationale:
            "Every iteration does a fixed amount of arithmetic, so T steps cost O(T) time, and storing the table for playback costs O(T) space.",
        uses: [
            "Removing the learning-rate search from small model training",
            "Meta-learning where the step size is an optimization variable",
            "Teaching the idea of differentiating through an optimizer",
        ],
        references: [
            "A. Baydin, R. Cornish, D. Rubio, M. Schmidt, and F. Wood, Online Learning Rate Adaptation with Hypergradient Descent, ICLR 2018",
            "J. Nocedal and S. Wright, Numerical Optimization, on step-size selection",
        ],
        workedExample:
            "Starting at w = 5 with target 0 and eta = 0.1, the first gradient is 5 and the next is 4 after the step. Their product is positive, so eta rises to 0.1 + 0.05 * 5 * 5 in the first iteration and keeps growing while the descent stays monotone. Once the parameter overshoots, the gradient changes sign, the product becomes negative, and eta is pulled back down.",
    },
    id: "hypergradient-descent",
    name: "Hypergradient Descent",
    category: "ml-ai",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: {
        w0: 5,
        target: 0,
        eta0: 0.1,
        beta: 0.05,
        etaMin: 0.0001,
        etaMax: 1.5,
        steps: 8,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize w, step size eta, and the previous gradient",
        "compute the gradient g at w",
        "take the step w = w - eta * g",
        "adapt eta = eta + beta * g * gPrev",
        "clamp eta to the allowed range and record the loss",
        "done: report the final w, eta, and loss",
    ],
};

export default module;
