/**
 * morans-i-spatial-autocorrelation.ts - Moran's I Spatial Autocorrelation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Moran's I measures whether nearby locations tend to hold similar values.
 * Each cell's value is centered on the mean, multiplied by the average
 * centered value of its neighbors, and summed. Dividing by the total variance
 * and by the total weight gives a statistic near zero for random arrangements,
 * positive for clustering of like values, and negative for a checkerboard of
 * opposites. A permutation test supplies the p-value without assuming
 * normality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(permutations * n) for n cells
 *   Space: O(n) for the values, lags, and permutation indices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One grid cell per location, labeled with its value.
 *   - The cell whose spatial lag is being computed is a pivot and its rook
 *     neighbors are comparing; permutation frames shade every cell.
 *   - meta carries the lag vector, I, its expectation, and permutation draws.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_VALUES = [1, 1, 1, 1, 1, 2, 2, 1, 1, 2, 3, 1, 1, 1, 1, 1];

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function neighborsOf(index: number, rows: number, cols: number): number[] {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const result: number[] = [];
    if (row > 0) result.push(index - cols);
    if (row < rows - 1) result.push(index + cols);
    if (col > 0) result.push(index - 1);
    if (col < cols - 1) result.push(index + 1);
    return result;
}

function makeCells(
    values: number[],
    rows: number,
    cols: number,
    center: number,
    neighbors: number[],
    done: boolean,
    shuffled: boolean,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === center) {
            state = "pivot";
        } else if (neighbors.includes(index)) {
            state = "comparing";
        } else if (shuffled) {
            state = "visited";
        }
        return {
            id: `cell-${index}`,
            type: "cell",
            label: `${value}`,
            value,
            state,
            x: index % cols,
            y: Math.floor(index / cols),
            width: 0,
            height: 0,
            metadata: { index, row: Math.floor(index / cols), col: index % cols, value },
        };
    });
}

function moransI(centered: number[], rows: number, cols: number): { statistic: number; lags: number[] } {
    const lags = centered.map((_value, index) => {
        const neighbors = neighborsOf(index, rows, cols);
        const sum = neighbors.reduce((acc, neighbor) => acc + (centered[neighbor] ?? 0), 0);
        return neighbors.length > 0 ? sum / neighbors.length : 0;
    });
    const cross = centered.reduce((acc, value, index) => acc + value * (lags[index] ?? 0), 0);
    const variance = centered.reduce((acc, value) => acc + value * value, 0);
    return { statistic: variance > 0 ? cross / variance : 0, lags };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as
            | { values?: number[]; rows?: number; cols?: number; permutations?: number; seed?: number }
            | null) ?? {};
    const values = Array.isArray(task.values) && task.values.length > 0 ? task.values.map(Number) : DEFAULT_VALUES;
    const n = values.length;
    const cols = Math.max(1, Math.min(n, Math.floor(task.cols ?? Math.sqrt(n))));
    const rows = Math.max(1, Math.ceil(n / cols));
    const permutations = Math.max(9, Math.min(999, Math.floor(task.permutations ?? 199)));
    const seed = Number.isFinite(task.seed) ? Math.floor(task.seed as number) : 2025;
    const mean = values.reduce((acc, value) => acc + value, 0) / Math.max(1, n);
    const centered = values.map((value) => value - mean);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], false, false),
        edges: [],
        description: `Moran's I on a ${rows} by ${cols} grid with ${n} cells and ${permutations} permutations.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, mean, I: 0, expected: -1 / Math.max(1, n - 1), lags: values.map(() => 0), permIs: [], pValue: 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], false, false),
        edges: [],
        description: `Mean value is ${mean.toFixed(4)}; center every cell by subtracting it.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, mean, I: 0, expected: -1 / Math.max(1, n - 1), lags: values.map(() => 0), permIs: [], pValue: 1 },
    };
    step += 1;

    const observed = moransI(centered, rows, cols);
    for (let index = 0; index < n; index += 1) {
        const neighbors = neighborsOf(index, rows, cols);
        yield {
            stepNumber: step,
            entities: makeCells(values, rows, cols, index, neighbors, false, false),
            edges: [],
            description: `Cell ${index} has ${neighbors.length} rook neighbors and spatial lag ${(observed.lags[index] ?? 0).toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, mean, I: 0, expected: -1 / Math.max(1, n - 1), lags: observed.lags, permIs: [], pValue: 1 },
        };
        step += 1;
    }

    const expected = -1 / Math.max(1, n - 1);
    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], false, false),
        edges: [],
        description: `Observed Moran's I is ${observed.statistic.toFixed(4)} from the centered cross product.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { n, mean, I: observed.statistic, expected, lags: observed.lags, permIs: [], pValue: 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], false, false),
        edges: [],
        description: `Under a random arrangement the expected value is ${expected.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, mean, I: observed.statistic, expected, lags: observed.lags, permIs: [], pValue: 1 },
    };
    step += 1;

    const rng = mulberry32(seed);
    const permIs: number[] = [];
    const shuffled = centered.slice();
    const reportEvery = Math.max(1, Math.floor(permutations / 6));
    for (let permutation = 0; permutation < permutations; permutation += 1) {
        for (let index = shuffled.length - 1; index > 0; index -= 1) {
            const swap = Math.floor(rng() * (index + 1));
            const temporary = shuffled[index]!;
            shuffled[index] = shuffled[swap]!;
            shuffled[swap] = temporary;
        }
        const permuted = moransI(shuffled, rows, cols);
        permIs.push(permuted.statistic);
        if (permutation % reportEvery === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(shuffled.map((value) => value + mean), rows, cols, -1, [], false, true),
                edges: [],
                description: `Permutation ${permutation + 1}: shuffled values give I = ${permuted.statistic.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { n, mean, I: observed.statistic, expected, lags: observed.lags, permIs: permIs.slice(), pValue: 1 },
            };
            step += 1;
        }
    }

    const extreme = permIs.filter((value) => Math.abs(value - expected) >= Math.abs(observed.statistic - expected)).length;
    const pValue = (extreme + 1) / (permutations + 1);

    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], false, false),
        edges: [],
        description: `${extreme} of ${permutations} permutations are at least as extreme, giving a pseudo p-value of ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { n, mean, I: observed.statistic, expected, lags: observed.lags, permIs: permIs.slice(), pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, rows, cols, -1, [], true, false),
        edges: [],
        description: `Done: I = ${observed.statistic.toFixed(4)}, expected ${expected.toFixed(4)}, p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { n, mean, I: observed.statistic, expected, lags: observed.lags, permIs: permIs.slice(), pValue, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Tobler's first law says nearby things are more alike than distant ones. Moran's I turns that into one number: center every value, then for each cell multiply its centered value by the average centered value of its neighbors. If high values sit next to high values and low next to low, the products are mostly positive. If high alternates with low, they are negative. A random map averages to about zero.",
        invariants: [
            "With row-standardized weights, summing all weights gives the number of cells n.",
            "The lag of a cell is the average of its centered neighbor values.",
            "Under a random permutation the expected statistic is -1/(n-1) regardless of the values.",
        ],
        correctness:
            "The statistic is a quadratic form z' W z divided by z' z. Under the null hypothesis the values are exchangeable, so every permutation of z is equally likely and the observed arrangement is one draw from that distribution. Comparing the observed deviation from the expectation with the same deviation for each permutation yields an exact-level Monte Carlo p-value, up to the standard plus-one correction.",
        complexityRationale:
            "Computing all lags touches each edge twice, which is O(n) on a planar grid, and each of the B permutations recomputes the quadratic form in O(n). The arrays for values, lags, and permutation statistics are O(n).",
        uses: [
            "Testing residuals of a spatial regression for leftover dependence",
            "Detecting clusters in epidemiology and crime mapping",
            "Measuring image texture and spatial structure in ecology",
        ],
        references: [
            "Moran, The Interpretation of Statistical Maps, JRSS B, 1948",
            "Cliff and Ord, Spatial Autocorrelation, Pion, 1973",
        ],
        workedExample:
            "On a three by three grid of all ones except a single high center, the center's neighbors are low, so the center contributes a negative product while the surrounding cells have positive lags. Depending on the balance the statistic can be positive overall, and the permutation test shows how often a shuffle does as well.",
    },
    id: "morans-i-spatial-autocorrelation",
    name: "Moran's I Spatial Autocorrelation",
    category: "statistics-probability",
    complexity: { time: "O(permutations * n)", space: "O(n)" },
    defaultInput: { values: DEFAULT_VALUES, rows: 4, cols: 4, permutations: 199, seed: 2025 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid values and build the row-standardized spatial weights",
        "compute the mean and center every cell value",
        "for each cell accumulate the weighted sum of its neighbors",
        "compute Moran's I from the cross product of value and lag over the variance",
        "set the expected value under randomness to minus one over n minus one",
        "shuffle the values many times and recompute I for each permutation",
        "estimate the pseudo p-value from the permutation distribution",
        "done: report I, its expectation, and the p-value",
    ],
};

export default module;
