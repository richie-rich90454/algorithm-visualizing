/**
 * hsic.ts - Hilbert-Schmidt Independence Criterion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HSIC measures whether two samples are dependent without assuming a linear
 * relationship. Each sample is mapped into a reproducing kernel Hilbert space
 * through a Gaussian kernel, the two kernel matrices are double-centered, and
 * the trace of their product estimates the squared Hilbert-Schmidt norm of the
 * cross-covariance operator. A permutation test shuffles one sample to build a
 * null distribution, and the fraction of null values at least as large as the
 * observed statistic is the p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(permutations * n^2)
 *   Space: O(n^2) for the two kernel matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per recorded null statistic, plus a highlighted observed bar.
 *   - Bars are colored by whether the null value exceeds the observed value.
 *   - Metadata carries the observed statistic, p-value, and permutation count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HsicInput {
    xs: number[];
    ys: number[];
    sigma: number;
    permutations: number;
    seed: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Gaussian kernel matrix for a one-dimensional sample. */
function gram(values: number[], sigma: number): number[][] {
    const denominator = 2 * sigma * sigma;
    return values.map((a) => values.map((b) => Math.exp(-((a - b) * (a - b)) / denominator)));
}

/** Double-center a square matrix: K - rowMeans - colMeans + grandMean. */
function center(matrix: number[][]): number[][] {
    const n = matrix.length;
    const rowMeans = matrix.map((row) => row.reduce((sum, value) => sum + value, 0) / n);
    const grandMean = rowMeans.reduce((sum, value) => sum + value, 0) / n;
    return matrix.map((row, i) =>
        row.map((value, j) => value - (rowMeans[i] ?? 0) - (rowMeans[j] ?? 0) + grandMean),
    );
}

/** HSIC estimate from two centered kernel matrices. */
function hsicStatistic(left: number[][], right: number[][]): number {
    const n = left.length;
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            total += (left[i]?.[j] ?? 0) * (right[i]?.[j] ?? 0);
        }
    }
    return total / ((n - 1) * (n - 1));
}

/** Seeded Fisher-Yates shuffle that leaves the input untouched. */
function shuffle(values: number[], random: () => number): number[] {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const swap = result[i] ?? 0;
        result[i] = result[j] ?? 0;
        result[j] = swap;
    }
    return result;
}

/** Build one bar per null statistic plus the observed statistic. */
function makeEntities(nullValues: number[], observed: number): VisualEntity[] {
    const bars: VisualEntity[] = [
        {
            id: "observed",
            type: "bar",
            label: `observed ${observed.toFixed(4)}`,
            value: observed,
            state: "pivot" as EntityState,
            x: 0,
            y: 0,
            width: 1,
            height: observed,
            metadata: { kind: "observed", statistic: observed },
        },
    ];
    nullValues.forEach((value, index) => {
        bars.push({
            id: `null-${index}`,
            type: "bar",
            label: value.toFixed(4),
            value,
            state: (value >= observed ? "comparing" : "visited") as EntityState,
            x: index + 1,
            y: 0,
            width: 1,
            height: value,
            metadata: { kind: "null", permutation: index, statistic: value },
        });
    });
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<HsicInput> | null) ?? {};
    const xs = Array.isArray(task.xs) && task.xs.length >= 3 ? task.xs : [1, 2, 3, 4, 5, 6];
    const ys =
        Array.isArray(task.ys) && task.ys.length === xs.length
            ? task.ys
            : [2.1, 1.9, 4.2, 3.8, 6.1, 5.9];
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 1.5;
    const permutations =
        typeof task.permutations === "number"
            ? Math.min(1000, Math.max(1, Math.floor(task.permutations)))
            : 40;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const n = xs.length;
    const random = mulberry32(seed);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        nullValues: number[],
        observed: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const exceed = nullValues.filter((value) => value >= observed).length;
        return {
            stepNumber: step,
            entities: makeEntities(nullValues, observed),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                n,
                sigma,
                permutations,
                seed,
                observed,
                recorded: nullValues.length,
                pValue: nullValues.length === 0 ? 1 : exceed / nullValues.length,
                ...extra,
            },
        };
    };

    yield emit(`Paired sample of ${n} points with kernel width ${sigma}.`, 0, [], 0);
    step += 1;

    const kernelX = gram(xs, sigma);
    const kernelY = gram(ys, sigma);
    yield emit(`Formed two ${n} by ${n} Gaussian kernel matrices.`, 1, [], 0);
    step += 1;

    const centeredX = center(kernelX);
    const centeredY = center(kernelY);
    yield emit("Double-centered both kernel matrices.", 2, [], 0);
    step += 1;

    const observed = hsicStatistic(centeredX, centeredY);
    yield emit(`Observed HSIC statistic ${observed.toFixed(5)}.`, 3, [], observed);
    step += 1;

    yield emit(`Running ${permutations} permutations of the y sample.`, 4, [], observed);
    step += 1;

    const nullValues: number[] = [];
    for (let permutation = 0; permutation < permutations; permutation += 1) {
        const shuffled = shuffle(ys, random);
        const permutedY = center(gram(shuffled, sigma));
        const value = hsicStatistic(centeredX, permutedY);
        nullValues.push(value);
        yield emit(
            `Permutation ${permutation + 1}: HSIC ${value.toFixed(5)}${value >= observed ? " exceeds" : " is below"} the observed value.`,
            5,
            nullValues.slice(),
            observed,
        );
        step += 1;
    }

    const exceed = nullValues.filter((value) => value >= observed).length;
    yield emit(
        `Done: observed ${observed.toFixed(5)}, p-value ${(exceed / permutations).toFixed(4)} from ${permutations} permutations.`,
        6,
        nullValues.slice(),
        observed,
        { pValue: exceed / permutations, exceed },
    );
}

const module: AlgorithmModule = {
    id: "hsic",
    name: "HSIC (Kernel Independence Test)",
    category: "ml-ai",
    complexity: { time: "O(permutations * n^2)", space: "O(n^2)" },
    defaultInput: {
        xs: [1, 2, 3, 4, 5, 6, 7, 8],
        ys: [2.1, 1.9, 4.3, 3.8, 6.2, 5.9, 8.1, 7.8],
        sigma: 1.5,
        permutations: 40,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "given paired samples (x1, y1) ... (xn, yn) and kernel width sigma",
        "form the Gaussian kernel matrices K for x and L for y",
        "double-center each kernel matrix by subtracting row, column, and grand means",
        "compute the observed HSIC statistic as the elementwise product sum divided by (n-1)^2",
        "for each of the requested permutations",
        "shuffle the y values with a seeded generator, re-center, and record the permuted HSIC value",
        "report the observed statistic and the fraction of permutations at least as large",
    ],
    education: {
        intuition:
            "If x and y are independent, their centered kernel matrices should be uncorrelated, so the elementwise product sums to something near zero. Dependence makes the two kernels align, and the permutation test calibrates how large that alignment is by chance.",
        invariants: [
            "Both kernel matrices stay symmetric and positive semidefinite after double centering.",
            "Each centered matrix has rows and columns that sum to zero.",
            "The permutation null distribution uses exactly the same x sample and the same kernel width.",
        ],
        correctness:
            "HSIC estimates the squared Hilbert-Schmidt norm of the cross-covariance operator between the two reproducing kernel Hilbert spaces. Under independence that operator is zero, and the estimator is nonnegative. The permutation test is valid because exchanging y values preserves the marginal distribution while destroying dependence, so the null distribution is exact for the exchangeability hypothesis.",
        complexityRationale:
            "Each kernel matrix has n squared entries, and each permutation re-centers and multiplies one n by n matrix, so the total cost is O(permutations * n^2). Storing both matrices and the null list takes O(n^2 + permutations) space.",
        uses: [
            "Detecting nonlinear dependence between features and targets",
            "Causal discovery tests and feature screening",
            "Comparing representations in representation learning",
        ],
        references: [
            "Gretton, Bousquet, Smola, and Scholkopf, Measuring Statistical Dependence with Hilbert-Schmidt Norms, ALT 2005",
            "Pfister, Buhlmann, Scholkopf, and Peters, Kernel-based Tests for Joint Independence, JMLR 2018",
        ],
        workedExample:
            "With x = (1, 2, 3, 4) and y = (1, 2, 3, 4), the two centered kernels almost coincide, so the observed HSIC is well above most shuffled values and the p-value is small. Replacing y with an unrelated alternating sequence pulls the statistic toward the null cloud.",
    },
};

export default module;
