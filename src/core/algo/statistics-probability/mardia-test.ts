/**
 * mardia-test.ts - Mardia's Multivariate Normality Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mardia's test checks whether multivariate data look like a single normal
 * cloud. It measures the Mahalanobis distance of every point from the sample
 * mean and summarizes them by their third and second moments: multivariate
 * skewness and multivariate kurtosis. Under normality the skewness statistic
 * is asymptotically chi-square and the kurtosis statistic is asymptotically
 * standard normal, so each gets a tail probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * p + n * p^2) for n points in p dimensions
 *   Space: O(n * p) for the centered data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One node per observation in the plane of its first two coordinates.
 *   - The mean node appears once it is computed, with an edge to every point.
 *   - Edge labels show the squared Mahalanobis distance at the final stage.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MardiaInput {
    data?: number[][];
}

const LANCZOS = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

/** Natural log of the gamma function (Lanczos, g = 7). */
export function logGamma(z: number): number {
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    }
    const shifted = z - 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < LANCZOS.length; i += 1) {
        x += (LANCZOS[i] ?? 0) / (shifted + i + 1);
    }
    const t = shifted + LANCZOS.length - 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

function lowerGammaSeries(a: number, x: number): number {
    let sum = 1 / a;
    let term = sum;
    for (let n = 1; n < 300; n += 1) {
        term *= x / (a + n);
        sum += term;
        if (Math.abs(term) < Math.abs(sum) * 1e-13) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
}

function upperGammaFraction(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i < 300; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = b + an / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < 1e-13) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Upper tail probability of a chi-square distribution. */
export function chiSquareUpper(df: number, statistic: number): number {
    if (statistic <= 0) {
        return 1;
    }
    const a = df / 2;
    const x = statistic / 2;
    if (x < a + 1) {
        return Math.min(1, Math.max(0, 1 - lowerGammaSeries(a, x)));
    }
    return Math.min(1, Math.max(0, upperGammaFraction(a, x)));
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26). */
export function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
        t *
        (0.254829592 +
            t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const erf = sign * (1 - poly * Math.exp(-z * z));
    return 0.5 * (1 + erf);
}

/** Inverse of a square matrix by Gauss-Jordan elimination with pivoting. */
export function inverseMatrix(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, r) =>
        Array.from({ length: 2 * n }, (_, c) => (c < n ? (row[c] ?? 0) : c - n === r ? 1 : 0)),
    );
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(a[r]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = r;
            }
        }
        const tmp = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = tmp;
        const diag = a[col]?.[col] ?? 0;
        if (Math.abs(diag) < 1e-14) {
            continue;
        }
        for (let c = 0; c < 2 * n; c += 1) {
            a[col]![c] = (a[col]?.[c] ?? 0) / diag;
        }
        for (let r = 0; r < n; r += 1) {
            if (r === col) {
                continue;
            }
            const factor = a[r]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let c = 0; c < 2 * n; c += 1) {
                a[r]![c] = (a[r]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function makeEntities(
    data: number[][],
    mean: number[] | null,
    distances: number[] | null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = data.map((point, index) => ({
        id: `point-${index}`,
        type: "node",
        label: `x${index}`,
        value: point,
        state: (distances !== null ? "highlight" : "unvisited") as EntityState,
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    const edges: VisualEdge[] = [];
    if (mean !== null) {
        entities.push({
            id: "mean",
            type: "node",
            label: "mean",
            value: mean,
            state: "path",
            x: mean[0] ?? 0,
            y: mean[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { isMean: true },
        });
        data.forEach((_point, index) => {
            edges.push({
                id: `edge-${index}`,
                sourceId: `point-${index}`,
                targetId: "mean",
                label: distances !== null ? (distances[index] ?? 0).toFixed(3) : "",
                state: (distances !== null ? "path" : "idle") as EntityState,
                directed: false,
            });
        });
    }
    return { entities, edges };
}

/** The Mardia test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MardiaInput | null) ?? {};
    const data: number[][] =
        Array.isArray(task.data) && task.data.length > 0
            ? task.data
            : [
                  [2, 3],
                  [3, 2],
                  [4, 5],
                  [5, 4],
                  [6, 7],
                  [7, 6],
                  [3, 8],
                  [8, 3],
                  [5, 5],
                  [9, 9],
                  [1, 2],
                  [4, 4],
              ];
    const n = data.length;
    const p = data[0]?.length ?? 0;

    let step = 0;
    yield {
        stepNumber: step,
        ...makeEntities(data, null, null),
        description: `${n} observations in ${p} dimensions.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            n,
            p,
            mean: [],
            covariance: [],
            inverse: [],
            distances: [],
            skewness: 0,
            kurtosis: 0,
        },
    };
    step += 1;

    const mean: number[] = new Array<number>(p).fill(0);
    for (const point of data) {
        for (let j = 0; j < p; j += 1) {
            mean[j] = (mean[j] ?? 0) + (point[j] ?? 0) / n;
        }
    }
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, null),
        description: `Sample mean (${mean.map((v) => v.toFixed(3)).join(", ")}).`,
        codeLineNumber: 1,
        layout: "point",
        meta: { n, p, mean, covariance: [], inverse: [], distances: [], skewness: 0, kurtosis: 0 },
    };
    step += 1;

    const covariance: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    for (const point of data) {
        for (let j = 0; j < p; j += 1) {
            for (let k = 0; k < p; k += 1) {
                covariance[j]![k] =
                    (covariance[j]?.[k] ?? 0) +
                    (((point[j] ?? 0) - (mean[j] ?? 0)) * ((point[k] ?? 0) - (mean[k] ?? 0))) / n;
            }
        }
    }
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, null),
        description: "Center the data and average the outer products to get the covariance matrix.",
        codeLineNumber: 2,
        layout: "point",
        meta: { n, p, mean, covariance, inverse: [], distances: [], skewness: 0, kurtosis: 0 },
    };
    step += 1;

    const inverse = inverseMatrix(covariance);
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, null),
        description: "Invert the covariance so distances can be measured in whitened space.",
        codeLineNumber: 3,
        layout: "point",
        meta: { n, p, mean, covariance, inverse, distances: [], skewness: 0, kurtosis: 0 },
    };
    step += 1;

    const distances = data.map((point) => {
        let value = 0;
        for (let j = 0; j < p; j += 1) {
            for (let k = 0; k < p; k += 1) {
                value +=
                    ((point[j] ?? 0) - (mean[j] ?? 0)) *
                    (inverse[j]?.[k] ?? 0) *
                    ((point[k] ?? 0) - (mean[k] ?? 0));
            }
        }
        return Math.max(0, value);
    });
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, distances),
        description: `Squared Mahalanobis distances range from ${Math.min(...distances).toFixed(3)} to ${Math.max(...distances).toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { n, p, mean, covariance, inverse, distances, skewness: 0, kurtosis: 0 },
    };
    step += 1;

    // Mardia's multivariate skewness is b1 = (1/n^2) sum_ij g_ij^3 with the
    // cross products g_ij = (x_i - mean)^T S^-1 (x_j - mean), not just the
    // cubed squared distances g_ii.
    const whitened = data.map((point) =>
        Array.from({ length: p }, (_value, b) =>
            point.reduce(
                (sum, value, a) => sum + ((value ?? 0) - (mean[a] ?? 0)) * (inverse[a]?.[b] ?? 0),
                0,
            ),
        ),
    );
    let skewSum = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            let g = 0;
            for (let b = 0; b < p; b += 1) {
                g += ((data[i]?.[b] ?? 0) - (mean[b] ?? 0)) * (whitened[j]?.[b] ?? 0);
            }
            skewSum += g ** 3;
        }
    }
    const skewness = skewSum / (n * n);
    const kurtosis = distances.reduce((sum, d) => sum + d ** 2, 0) / n;
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, distances),
        description: `Multivariate skewness ${skewness.toFixed(4)} and kurtosis ${kurtosis.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { n, p, mean, covariance, inverse, distances, skewness, kurtosis },
    };
    step += 1;

    const skewDf = (p * (p + 1) * (p + 2)) / 6;
    const skewStatistic = (n * skewness) / 6;
    const skewP = chiSquareUpper(skewDf, skewStatistic);
    const kurtZ = (kurtosis - p * (p + 2)) / Math.sqrt((8 * p * (p + 2)) / n);
    const kurtP = 2 * (1 - normalCdf(Math.abs(kurtZ)));
    yield {
        stepNumber: step,
        ...makeEntities(data, mean, distances),
        description: `Skewness p-value ${skewP.toFixed(4)} (chi-square, df ${skewDf}) and kurtosis p-value ${kurtP.toFixed(4)} (z ${kurtZ.toFixed(3)}).`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            n,
            p,
            mean,
            covariance,
            inverse,
            distances,
            skewness,
            kurtosis,
            skewStatistic,
            skewDf,
            skewP,
            kurtZ,
            kurtP,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        ...makeEntities(data, mean, distances),
        description:
            "Done: large skewness or kurtosis tail probabilities near zero cast doubt on normality.",
        codeLineNumber: 7,
        layout: "point",
        meta: {
            n,
            p,
            mean,
            covariance,
            inverse,
            distances,
            skewness,
            kurtosis,
            skewStatistic,
            skewDf,
            skewP,
            kurtZ,
            kurtP,
        },
    };
}

/** The Mardia test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A normal cloud is symmetric around its mean and its points thin out at a predictable rate. Mardia measures both habits at once: skewness checks whether the cloud leans to one side, and kurtosis checks whether it has too many or too few far-away points. Distances are measured after whitening by the covariance, so the test does not care about the units or the tilt of the cloud.",
        invariants: [
            "Each squared distance is nonnegative because the covariance is positive semidefinite.",
            "Skewness and kurtosis are unchanged by any invertible affine transformation of the data.",
            "Under normality the expected kurtosis is p(p + 2).",
        ],
        correctness:
            "If x is multivariate normal, the whitened vector has identity covariance, so its squared norm is chi-square with p degrees of freedom. The third and fourth moments of that chi-square give exactly the null mean p(p+2) and variance 8p(p+2) used for the kurtosis z-score, and the skewness statistic n * b1 / 6 is asymptotically chi-square with p(p+1)(p+2)/6 degrees of freedom. Whitening is affine invariant, which is why the test does not depend on the coordinate system.",
        complexityRationale:
            "Centering and accumulating the covariance touch n points with p^2 entries each, the inversion is p^3, and the distances are another n * p^2. Skewness needs every cross product g_ij, which is O(n^2 p) after whitening the n points once. The centered data and the distance list are the only large storage, so space is O(n * p).",
        uses: [
            "Checking normality assumptions before discriminant analysis",
            "Quality control on multivariate sensor readings",
            "Screening data before Hotelling-type tests",
        ],
        references: [
            "Mardia, Measures of Multivariate Skewness and Kurtosis with Applications, Biometrika 1970",
            "Rencher and Christensen, Methods of Multivariate Analysis, Chapter 4",
        ],
        workedExample:
            "For two perfectly symmetric points at (1, 0) and (-1, 0), the mean is zero and the covariance is identity. Each squared distance is one, so skewness is one and kurtosis is one. With only two points the asymptotic p-values are meaningless, which is why the test is used on samples of a reasonable size.",
    },
    id: "mardia-test",
    name: "Mardia's Multivariate Normality Test",
    category: "statistics-probability",
    complexity: { time: "O(n^2 * p + n * p^2)", space: "O(n * p)" },
    defaultInput: {
        data: [
            [2, 3],
            [3, 2],
            [4, 5],
            [5, 4],
            [6, 7],
            [7, 6],
            [3, 8],
            [8, 3],
            [5, 5],
            [9, 9],
            [1, 2],
            [4, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given an n by p data matrix",
        "compute the sample mean vector",
        "accumulate the covariance matrix around the mean",
        "invert the covariance matrix",
        "compute each point's squared Mahalanobis distance",
        "average the cubed and squared distances for skewness and kurtosis",
        "convert both statistics to tail probabilities",
        "done: judge normality from the two p-values",
    ],
};

export default module;
