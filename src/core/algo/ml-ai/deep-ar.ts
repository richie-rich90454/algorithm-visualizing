/**
 * deep-ar.ts - DeepAR Autoregressive Probabilistic Forecast
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DeepAR is an autoregressive recurrent network trained with a parametric
 * likelihood. At each time step a shared recurrent cell consumes the previous
 * observation and produces a hidden state; a small head turns that state into
 * the mean and standard deviation of a Gaussian. The negative log-likelihood
 * of the next observation trains the cell, and after the observed series ends
 * the predicted mean is fed back as the input to roll the forecast forward.
 * This demo uses fixed, seeded weights so the whole rollout is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(length * hidden)
 *   Space: O(hidden + horizon)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Visited nodes are observed values of the series.
 *   - The comparing node is the current one-step prediction.
 *   - Highlighted nodes on the right are the forecast path.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface DeepARInput {
    series?: number[];
    horizon?: number;
    hidden?: number;
    seed?: number;
}

interface Cell {
    wx: number[];
    wh: number[][];
    b: number[];
    wmu: number[];
    wsig: number[];
}

function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function buildCell(hidden: number, state: { s: number }): Cell {
    const draw = () => nextUniform(state) - 0.5;
    return {
        wx: Array.from({ length: hidden }, draw),
        wh: Array.from({ length: hidden }, () => Array.from({ length: hidden }, draw)),
        b: Array.from({ length: hidden }, draw),
        wmu: Array.from({ length: hidden }, draw),
        wsig: Array.from({ length: hidden }, draw),
    };
}

function stepHidden(cell: Cell, x: number, h: number[]): number[] {
    return h.map((_, j) => {
        let sum = (cell.wx[j] ?? 0) * x + (cell.b[j] ?? 0);
        for (let k = 0; k < h.length; k += 1) {
            sum += (cell.wh[j]?.[k] ?? 0) * (h[k] ?? 0);
        }
        return Math.tanh(sum);
    });
}

function dot(weights: number[], h: number[]): number {
    return weights.reduce((sum, w, k) => sum + w * (h[k] ?? 0), 0);
}

function makeEntities(series: number[], upto: number, prediction: number | null, forecast: number[]): VisualEntity[] {
    const entities: VisualEntity[] = series.slice(0, upto + 1).map((value, i) => ({
        id: `obs-${i}`,
        type: "node" as const,
        label: value.toFixed(2),
        value,
        state: i === upto ? "active" : "visited",
        x: i,
        y: value,
        width: 0,
        height: 0,
        metadata: { index: i, role: "observed" },
    }));
    if (prediction !== null) {
        entities.push({
            id: `pred-${upto}`,
            type: "node",
            label: prediction.toFixed(2),
            value: prediction,
            state: "comparing",
            x: upto,
            y: prediction,
            width: 0,
            height: 0,
            metadata: { index: upto, role: "prediction" },
        });
    }
    forecast.forEach((value, j) => {
        entities.push({
            id: `fc-${j}`,
            type: "node",
            label: value.toFixed(2),
            value,
            state: "highlight",
            x: series.length + j,
            y: value,
            width: 0,
            height: 0,
            metadata: { index: j, role: "forecast" },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DeepARInput | null) ?? {};
    const series = Array.isArray(task.series)
        ? task.series.map((v) => Number(v) || 0).slice(0, 40)
        : [0.2, 0.5, 0.4, 0.8, 0.7, 1.1, 0.9, 1.3, 1.2, 1.5];
    const horizon = Math.max(1, Math.min(12, Math.floor(Number(task.horizon ?? 5)) || 5));
    const hidden = Math.max(1, Math.min(8, Math.floor(Number(task.hidden ?? 4)) || 4));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 7)) || 7);
    const cell = buildCell(hidden, { s: seed >>> 0 });
    const halfLog2Pi = 0.5 * Math.log(2 * Math.PI);

    let h = new Array<number>(hidden).fill(0);
    let cumulative = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(series, 0, null, []),
        edges: [],
        description: `Initialize a hidden state of size ${hidden} and a Gaussian output head for the series.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { step: 0, hidden: [...h], cumulativeNll: 0, averageNll: 0, seriesLength: series.length },
    };
    step += 1;

    for (let t = 1; t < series.length; t += 1) {
        h = stepHidden(cell, series[t - 1] ?? 0, h);
        yield {
            stepNumber: step,
            entities: makeEntities(series, t, null, []),
            edges: [],
            description: `Step ${t}: the recurrent cell absorbs observation ${(series[t - 1] ?? 0).toFixed(2)} and updates its hidden state.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { step: t, hidden: [...h], cumulativeNll: cumulative, averageNll: cumulative / Math.max(1, t - 1), seriesLength: series.length },
        };
        step += 1;

        const mu = dot(cell.wmu, h);
        const rawSigma = Math.max(-2, Math.min(1, dot(cell.wsig, h)));
        const sigma = Math.exp(rawSigma);
        yield {
            stepNumber: step,
            entities: makeEntities(series, t, mu, []),
            edges: [],
            description: `Predict mean ${mu.toFixed(2)} and standard deviation ${sigma.toFixed(2)} for time ${t}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { step: t, mu, sigma, hidden: [...h], cumulativeNll: cumulative, averageNll: cumulative / Math.max(1, t - 1), seriesLength: series.length },
        };
        step += 1;

        const z = ((series[t] ?? 0) - mu) / sigma;
        const nll = 0.5 * z * z + Math.log(sigma) + halfLog2Pi;
        cumulative += nll;
        yield {
            stepNumber: step,
            entities: makeEntities(series, t, mu, []),
            edges: [],
            description: `Observation ${(series[t] ?? 0).toFixed(2)} gives z = ${z.toFixed(2)} and negative log-likelihood ${nll.toFixed(3)} (running ${cumulative.toFixed(3)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: { step: t, mu, sigma, nll, cumulativeNll: cumulative, averageNll: cumulative / t, hidden: [...h], seriesLength: series.length },
        };
        step += 1;
    }

    const forecast: number[] = [];
    let last = series[series.length - 1] ?? 0;
    for (let j = 0; j < horizon; j += 1) {
        h = stepHidden(cell, last, h);
        last = dot(cell.wmu, h);
        forecast.push(last);
    }
    yield {
        stepNumber: step,
        entities: makeEntities(series, series.length - 1, null, forecast),
        edges: [],
        description: `Feed each predicted mean back into the cell to forecast ${horizon} steps: (${forecast.map((v) => v.toFixed(2)).join(", ")}).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { step: series.length - 1, forecast: [...forecast], cumulativeNll: cumulative, averageNll: cumulative / Math.max(1, series.length - 1), hidden: [...h], seriesLength: series.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(series, series.length - 1, null, forecast),
        edges: [],
        description: `Done: average negative log-likelihood ${(cumulative / Math.max(1, series.length - 1)).toFixed(4)} over ${series.length - 1} steps.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { step: series.length - 1, forecast: [...forecast], cumulativeNll: cumulative, averageNll: cumulative / Math.max(1, series.length - 1), seriesLength: series.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A forecasting model that outputs a single number cannot express uncertainty. DeepAR instead outputs a whole probability distribution for the next value, here a Gaussian with a learned mean and spread. The same recurrent cell is reused at every time step, so the model can consume series of any length and can keep generating after the data ends by feeding its own prediction back in.",
        invariants: [
            "The hidden state is a deterministic function of the observations seen so far and the fixed weights.",
            "The one-step distribution at time t depends only on observations before t.",
            "The cumulative loss is the sum of the per-step negative log-likelihoods.",
        ],
        correctness:
            "For a Gaussian likelihood the negative log-likelihood of an observation y given mean mu and standard deviation sigma is half of ((y - mu)/sigma) squared plus log sigma plus half the log of two pi. Summing these terms gives the joint loss because the model factorizes the series into one-step conditionals. During forecasting the model substitutes its own mean for the missing observation, which is the standard plug-in rollout for a one-step-ahead model.",
        complexityRationale:
            "Each step multiplies a hidden-by-hidden matrix by the state and applies small heads, costing O(hidden^2) arithmetic; with a fixed hidden size this is linear in the series length. Storing the state and the horizon path takes O(hidden + horizon) space.",
        uses: [
            "Probabilistic demand and sales forecasting across many related series",
            "Anomaly detection from the likelihood assigned to each observation",
            "Scenario generation for financial or operational time series",
        ],
        references: [
            "Salinas, Flunkert, Gasthaus, and Januschowski, DeepAR: Probabilistic Forecasting with Autoregressive Recurrent Networks, International Journal of Forecasting 2020",
            "Bengio, Senecal, and others, A Neural Probabilistic Language Model, JMLR 2003",
        ],
        workedExample:
            "At time 3 the cell predicts mean 0.45 and standard deviation 0.30 while the observation is 0.80. Then z = 1.17, so the loss is 0.5 times 1.36 plus log 0.30 plus 0.92, about 0.61. After the last observation the predicted mean is fed back five times to produce the forecast path.",
    },
    id: "deep-ar",
    name: "DeepAR Probabilistic Forecasting",
    category: "ml-ai",
    complexity: { time: "O(length * hidden)", space: "O(hidden + horizon)" },
    defaultInput: {
        series: [0.2, 0.5, 0.4, 0.8, 0.7, 1.1, 0.9, 1.3, 1.2, 1.5],
        horizon: 5,
        hidden: 4,
        seed: 7,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the hidden state and the Gaussian output head",
        "for each observed step, update the recurrent state",
        "predict the mean and standard deviation",
        "accumulate the Gaussian negative log-likelihood",
        "roll the forecast forward using each predicted mean",
        "done: report the average loss and the forecast path",
    ],
};

export default module;
