/**
 * noise-contrastive-estimation.ts - Noise Contrastive Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many density models are only known up to a normalizing constant, so their
 * likelihood cannot be maximized directly. Noise contrastive estimation turns
 * the problem into classification: draw samples from the data and from a known
 * noise distribution, then learn to tell them apart. If the model is written
 * as p_theta(x) = exp(f_theta(x)) q(x) / Z, the optimal discriminator has
 * log-odds f_theta(x) - log Z, so the slope learned by logistic regression is
 * the unnormalized log-density ratio. Here f_theta(x) = theta * x, and each
 * Newton step uses the gradient and Hessian of the balanced log-likelihood.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (n_data + n_noise))
 *   Space: O(iterations) for the recorded table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - A table with one row per Newton iteration.
 *   - Columns hold the iteration, theta, gradient, Hessian, and mean loss.
 *   - The row just computed is highlighted; the final frame marks every row.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface NceInput {
    data?: number[];
    noise?: number[];
    iterations?: number;
}

const DEFAULT_DATA = [1.2, 0.4, 2.1, 0.9, 1.6, 0.1, 1.1, 2.4, 0.7, 1.8];
const DEFAULT_NOISE = [-0.5, 0.8, -1.2, 0.3, 1.0, -0.7, 0.1, -0.2, 1.4, -1.1];
const COLUMNS = ["iteration", "theta", "gradient", "hessian", "loss"] as const;

/** Numerically stable logistic function. */
function sigmoid(z: number): number {
    if (z >= 0) {
        return 1 / (1 + Math.exp(-z));
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

interface NceStats {
    gradient: number;
    hessian: number;
    loss: number;
}

/** Gradient, Hessian, and mean negative log-likelihood of the NCE objective. */
function evaluate(theta: number, data: number[], noise: number[]): NceStats {
    let gradient = 0;
    let hessian = 0;
    let loss = 0;
    for (const x of data) {
        const p = sigmoid(theta * x);
        gradient += x * (1 - p);
        hessian += x * x * p * (1 - p);
        loss -= Math.log(Math.max(1e-12, p));
    }
    for (const x of noise) {
        const p = sigmoid(theta * x);
        gradient -= x * p;
        hessian += x * x * p * (1 - p);
        loss -= Math.log(Math.max(1e-12, 1 - p));
    }
    const count = Math.max(1, data.length + noise.length);
    return { gradient: gradient / count, hessian: hessian / count, loss: loss / count };
}

function makeCells(rows: number[][], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${COLUMNS[c] ?? "value"}=${value.toFixed(4)}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: COLUMNS[c] ?? "value" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NceInput | null) ?? {};
    const data =
        Array.isArray(task.data) && task.data.length > 0 ? task.data.map(Number) : DEFAULT_DATA;
    const noise =
        Array.isArray(task.noise) && task.noise.length > 0 ? task.noise.map(Number) : DEFAULT_NOISE;
    const iterations = Math.min(40, Math.max(1, Math.floor(task.iterations ?? 8)));

    const dataMean = data.reduce((sum, value) => sum + value, 0) / data.length;
    const noiseMean = noise.reduce((sum, value) => sum + value, 0) / noise.length;
    let theta = 0;
    let step = 0;

    const initial = evaluate(theta, data, noise);
    let lastStats: NceStats = initial;
    const rows: number[][] = [[0, theta, initial.gradient, initial.hessian, initial.loss]];

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done: boolean,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(rows, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                iteration: rows.length - 1,
                theta,
                gradient: lastStats.gradient,
                hessian: lastStats.hessian,
                loss: rows[rows.length - 1]?.[4] ?? initial.loss,
                dataMean,
                noiseMean,
                dataCount: data.length,
                noiseCount: noise.length,
                done,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Starting NCE at theta 0 with ${data.length} data and ${noise.length} noise samples.`,
        0,
        false,
    );

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const stats = evaluate(theta, data, noise);
        lastStats = stats;
        yield emit(1, `Newton iteration ${iteration}.`, rows.length - 1, false, { iteration });

        yield emit(
            2,
            `Scored data samples: their mean log-odds share is theta times ${dataMean.toFixed(4)}.`,
            rows.length - 1,
            false,
            {
                gradient: stats.gradient,
                hessian: stats.hessian,
                loss: stats.loss,
            },
        );
        yield emit(
            2,
            `Scored noise samples: their mean log-odds share is theta times ${noiseMean.toFixed(4)}.`,
            rows.length - 1,
            false,
            {
                gradient: stats.gradient,
                hessian: stats.hessian,
                loss: stats.loss,
            },
        );
        yield emit(
            3,
            `Gradient of the NCE objective is ${stats.gradient.toFixed(6)}.`,
            rows.length - 1,
            false,
            { gradient: stats.gradient, hessian: stats.hessian },
        );

        const hessian = Math.max(1e-9, stats.hessian);
        yield emit(
            4,
            `Hessian is ${hessian.toFixed(6)}, so the Newton step is ${(stats.gradient / hessian).toFixed(6)}.`,
            rows.length - 1,
            false,
            {
                hessian,
            },
        );

        theta += stats.gradient / hessian;
        const updated = evaluate(theta, data, noise);
        lastStats = updated;
        rows.push([iteration, theta, updated.gradient, updated.hessian, updated.loss]);
        yield emit(
            4,
            `Updated theta to ${theta.toFixed(6)} with mean loss ${updated.loss.toFixed(6)}.`,
            rows.length - 1,
            false,
            {
                gradient: updated.gradient,
                hessian: updated.hessian,
                loss: updated.loss,
            },
        );
    }

    yield emit(
        5,
        `Done: theta ${theta.toFixed(6)} estimates the log-density ratio slope.`,
        -1,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A model that is only known up to a constant cannot be fit by likelihood, because the constant depends on the parameters. NCE sidesteps the constant by asking a simpler question: can a classifier tell real data from samples of a known noise distribution? The log-odds the classifier learns equals the log ratio of the model to the noise, and since the noise is known, the model's log-density is recovered up to an additive constant. Fitting the classifier is ordinary logistic regression, so no normalization is ever needed.",
        invariants: [
            "The Hessian is a weighted sum of squared sample values with positive weights, so it stays nonnegative.",
            "The gradient vanishes exactly when the predicted data probabilities balance the predicted noise probabilities.",
            "Each Newton step moves theta toward the stationary point because the objective is concave in theta.",
        ],
        correctness:
            "The balanced objective is a sum of concave log-sigmoid terms in theta, so any stationary point is a global maximum. At the optimum the score equations hold, and for a model of the form exp(theta x) q(x) / Z the optimal log-odds are theta x minus a constant. Hence the fitted slope recovers the model parameter, while the discarded constant is the log normalizer that NCE deliberately avoids estimating.",
        complexityRationale:
            "Each Newton iteration scores every data and noise sample once, which costs O(n). The Hessian is a scalar here because the model has a single parameter, so solving the Newton system is O(1) per iteration. The table keeps one row per iteration, giving O(iterations) space.",
        uses: [
            "Fitting unnormalized statistical models such as energy-based models and language models",
            "Word embeddings trained with negative sampling, which is a close relative of NCE",
            "Estimating density ratios for anomaly detection and two-sample comparison",
        ],
        references: [
            "Gutmann and Hyvarinen, Noise-Contrastive Estimation: A New Estimation Principle for Unnormalized Statistical Models, AISTATS 2010",
            "Mnih and Teh, A Fast and Simple Algorithm for Training Neural Probabilistic Language Models, ICML 2012",
        ],
        workedExample:
            "Take data values centered near one and noise values centered near zero. At theta zero the gradient is positive because data samples outweigh noise samples, so the first Newton step jumps to roughly one. Near theta one the predicted probabilities balance and the gradient shrinks to zero, which is exactly the slope of the log ratio between a unit-variance density centered at one and one centered at zero.",
    },
    id: "noise-contrastive-estimation",
    name: "Noise Contrastive Estimation",
    category: "ml-ai",
    complexity: { time: "O(iterations * n)", space: "O(iterations)" },
    defaultInput: { data: DEFAULT_DATA, noise: DEFAULT_NOISE, iterations: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize theta = 0",
        "for each Newton iteration",
        "compute the data and noise log-odds sigmoid(theta * x)",
        "gradient = mean data x * (1 - sigmoid) - mean noise x * sigmoid",
        "hessian = mean x^2 * sigmoid * (1 - sigmoid), then theta = theta + gradient / hessian",
        "done: theta estimates the log-density ratio slope",
    ],
};

export default module;
