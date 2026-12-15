/**
 * n-beats.ts - N-BEATS Residual Basis Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * N-BEATS stacks fully connected blocks that each produce two things: a
 * backcast, which explains part of the lookback window, and a forecast, which
 * contributes part of the horizon prediction. The backcast is subtracted from
 * the residual before the next block sees it, so every block models only what
 * the earlier blocks left unexplained. This demo uses a two-coefficient trend
 * basis (a constant and a normalized time index) so every expansion is exact
 * and easy to replay.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(blocks * lookback)
 *   Space: O(lookback + horizon) for the residual and aggregate forecast
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Solid nodes are the observed lookback window.
 *   - Hollow nodes are the residual entering the current block.
 *   - Highlighted nodes on the right are the aggregate forecast so far.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface NBeatsInput {
    series?: number[];
    horizon?: number;
    blocks?: number;
    seed?: number;
}

/** Deterministic linear congruential generator. */
function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

/** One small linear map per block, from the lookback window to two coefficients. */
function buildWeights(lookback: number, blocks: number, state: { s: number }): number[][][] {
    return Array.from({ length: blocks }, () =>
        Array.from({ length: lookback }, () =>
            Array.from({ length: 2 }, () => nextUniform(state) - 0.5),
        ),
    );
}

/** Basis rows [1, t] for time positions from `start` to `start + length - 1`. */
function trendBasis(length: number, start: number, half: number): number[][] {
    const span = Math.max(1, half);
    return Array.from({ length }, (_, i) => [1, (start + i - half) / span]);
}

/** Basis expansion: row i of the basis times the coefficient vector. */
function expand(basis: number[][], theta: number[]): number[] {
    return basis.map((row) => (row[0] ?? 0) * (theta[0] ?? 0) + (row[1] ?? 0) * (theta[1] ?? 0));
}

function makeEntities(
    series: number[],
    residual: number[],
    aggregate: number[],
    residualState: "idle" | "visited" | "comparing",
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    series.forEach((value, i) => {
        entities.push({
            id: `hist-${i}`,
            type: "node",
            label: value.toFixed(2),
            value,
            state: "idle",
            x: i,
            y: value,
            width: 0,
            height: 0,
            metadata: { index: i, role: "history" },
        });
    });
    residual.forEach((value, i) => {
        entities.push({
            id: `res-${i}`,
            type: "node",
            label: value.toFixed(2),
            value,
            state: residualState,
            x: i,
            y: value,
            width: 0,
            height: 0,
            metadata: { index: i, role: "residual" },
        });
    });
    aggregate.forEach((value, j) => {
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
    const task = (input as NBeatsInput | null) ?? {};
    const series = Array.isArray(task.series)
        ? task.series.map((v) => Number(v) || 0).slice(0, 24)
        : [1, 2, 2, 3, 3, 4, 4, 5];
    const lookback = Math.max(3, series.length);
    const horizon = Math.max(1, Math.min(12, Math.floor(Number(task.horizon ?? 4)) || 4));
    const blocks = Math.max(1, Math.min(6, Math.floor(Number(task.blocks ?? 2)) || 2));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 42)) || 42);
    const weights = buildWeights(lookback, blocks, { s: seed >>> 0 });
    const half = (lookback - 1) / 2;
    const backBasis = trendBasis(lookback, 0, half);
    const foreBasis = trendBasis(horizon, lookback, half);

    let residual = [...series];
    const aggregate = new Array<number>(horizon).fill(0);
    const backcasts: number[][] = [];
    const partials: number[][] = [];
    const thetas: number[][] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(series, residual, aggregate, "idle"),
        edges: [],
        description: `Read a lookback window of ${lookback} values and copy it into the residual.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { block: 0, residualNorm: Math.hypot(...residual), horizon, blocks },
    };
    step += 1;

    for (let block = 0; block < blocks; block += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "visited"),
            edges: [],
            description: `Block ${block + 1} receives the residual left by the previous blocks.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { block, residualNorm: Math.hypot(...residual), horizon, blocks },
        };
        step += 1;

        const matrix = weights[block] ?? [];
        const theta = [0, 1].map((k) =>
            residual.reduce((sum, value, i) => sum + (matrix[i]?.[k] ?? 0) * value, 0),
        );
        thetas.push(theta);
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "comparing"),
            edges: [],
            description: `Project the residual onto the basis: theta = (${theta[0]?.toFixed(3)}, ${theta[1]?.toFixed(3)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { block, theta: [...theta], residualNorm: Math.hypot(...residual), horizon, blocks },
        };
        step += 1;

        const backcast = expand(backBasis, theta);
        backcasts.push(backcast);
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "comparing"),
            edges: [],
            description: `Expand theta into the backcast over the lookback window.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { block, theta: [...theta], backcast: [...backcast], residualNorm: Math.hypot(...residual), horizon, blocks },
        };
        step += 1;

        const partial = expand(foreBasis, theta);
        partials.push(partial);
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "comparing"),
            edges: [],
            description: `Expand the same theta over the horizon to get the partial forecast.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { block, theta: [...theta], partialForecast: [...partial], residualNorm: Math.hypot(...residual), horizon, blocks },
        };
        step += 1;

        residual = residual.map((value, i) => value - (backcast[i] ?? 0));
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "visited"),
            edges: [],
            description: `Subtract the backcast from the residual; its norm is now ${Math.hypot(...residual).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { block, residualNorm: Math.hypot(...residual), residual: [...residual], horizon, blocks },
        };
        step += 1;

        for (let j = 0; j < horizon; j += 1) {
            aggregate[j] = (aggregate[j] ?? 0) + (partial[j] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeEntities(series, residual, aggregate, "idle"),
            edges: [],
            description: `Add the partial forecast to the aggregate: (${aggregate.map((v) => v.toFixed(2)).join(", ")}).`,
            codeLineNumber: 6,
            layout: "point",
            meta: { block, aggregate: [...aggregate], residualNorm: Math.hypot(...residual), horizon, blocks },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(series, residual, aggregate, "idle"),
        edges: [],
        description: `Done: forecast (${aggregate.map((v) => v.toFixed(2)).join(", ")}) from ${blocks} blocks; residual norm ${Math.hypot(...residual).toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            block: blocks,
            forecast: [...aggregate],
            residual: [...residual],
            backcasts,
            partialForecasts: partials,
            thetas,
            horizon,
            blocks,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of asking one network to predict the future directly, N-BEATS asks a stack of small blocks to explain the past first. Each block removes the part of the lookback window it can explain and passes only the leftover residual forward. The forecasts produced along the way are summed, so the final prediction is a sum of simple basis shapes rather than one opaque output.",
        invariants: [
            "The residual after block k equals the original window minus the sum of the first k backcasts.",
            "The aggregate forecast after block k equals the sum of the first k partial forecasts.",
            "Every block sees only the residual, never the original window.",
        ],
        correctness:
            "Because each block's backcast is subtracted exactly, the residual sequence telescopes: after the last block the residual plus all backcasts reconstructs the input window. The aggregate forecast is maintained by the same additive rule, so summing partial forecasts is exactly the forecast of the summed basis expansions. With a linear basis each partial forecast is theta times the basis matrix, which is what the frames display.",
        complexityRationale:
            "Each block applies a lookback-by-two linear map and expands two basis matrices, so a block costs O(lookback + horizon). With a fixed number of blocks the total is O(blocks * lookback) time and O(lookback + horizon) space for the residual and aggregate.",
        uses: [
            "Univariate time-series forecasting with interpretable trend and seasonality bases",
            "Load forecasting and demand planning where residual stacking helps",
            "A teaching example of doubly residual stacking in deep forecasting",
        ],
        references: [
            "Oreshkin, Carpov, Chapados, and Bengio, N-BEATS: Neural Basis Expansion Analysis for Interpretable Time Series Forecasting, ICLR 2020",
            "Zeng, Chen, Zhang, and Xu, Are Transformers Effective for Time Series Forecasting?, AAAI 2023",
        ],
        workedExample:
            "With the window 1, 2, 2, 3, 3, 4, 4, 5 and theta = (2, 1), the backcast is 2 plus a ramp from -1 to 1 scaled by the window, and the residual becomes the window minus that shape. The partial forecast extends the same ramp past the window; adding the next block's partial forecast gives the final four-step prediction.",
    },
    id: "n-beats",
    name: "N-BEATS (Residual Basis Expansion)",
    category: "ml-ai",
    complexity: { time: "O(blocks * lookback)", space: "O(lookback + horizon)" },
    defaultInput: { series: [1, 2, 2, 3, 3, 4, 4, 5], horizon: 4, blocks: 2, seed: 42 },
    visualType: "point",
    run,
    pseudocode: [
        "read the lookback window and initialize the residual and aggregate forecast",
        "for each block in the stack",
        "project the residual onto the basis coefficients with a linear map",
        "expand the coefficients into a backcast over the lookback window",
        "expand the coefficients into a partial forecast over the horizon",
        "subtract the backcast from the residual",
        "add the partial forecast to the aggregate",
        "done: report the aggregate forecast",
    ],
};

export default module;
