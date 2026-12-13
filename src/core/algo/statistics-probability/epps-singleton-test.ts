/**
 * epps-singleton-test.ts - Epps-Singleton Two-Sample Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Epps-Singleton test compares two samples through their empirical
 * characteristic functions, the average of the complex exponential at a few
 * chosen frequencies. At each frequency the real and imaginary parts are
 * averaged separately for each sample, and their differences form a vector.
 * The covariance of that vector is estimated from the same data, and a
 * quadratic form turns it into a statistic with a chi-square null distribution.
 * It is a smooth alternative to rank tests that still needs no normality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((n + m) * K + K^3) for K frequencies
 *   Space: O(K^2) for the covariance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per cosine and sine mean at each frequency for both samples.
 *   - Two more bars show the quadratic-form statistic and its p-value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const aug: number[][] = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_v, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(aug[row]?.[col] ?? 0) > Math.abs(aug[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (pivot !== col) {
            const tmp = aug[col] as number[];
            aug[col] = aug[pivot] as number[];
            aug[pivot] = tmp;
        }
        const pv = aug[col]?.[col] ?? 0;
        if (Math.abs(pv) < 1e-15) continue;
        const pivotRow = aug[col] as number[];
        for (let j = 0; j < 2 * n; j += 1) pivotRow[j] = (pivotRow[j] ?? 0) / pv;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const target = aug[row] as number[];
            const factor = target[col] ?? 0;
            if (factor === 0) continue;
            for (let j = 0; j < 2 * n; j += 1) target[j] = (target[j] ?? 0) - factor * (pivotRow[j] ?? 0);
        }
    }
    return aug.map((row) => row.slice(n));
}

function covariance(vectors: number[][]): number[][] {
    const n = Math.max(1, vectors.length);
    const dim = vectors[0]?.length ?? 0;
    const mean = Array.from({ length: dim }, (_v, j) => vectors.reduce((sum, vector) => sum + (vector[j] ?? 0), 0) / n);
    const cov: number[][] = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
    for (const vector of vectors) {
        for (let a = 0; a < dim; a += 1) {
            for (let b = 0; b < dim; b += 1) {
                cov[a]![b] = (cov[a]?.[b] ?? 0) + ((vector[a] ?? 0) - (mean[a] ?? 0)) * ((vector[b] ?? 0) - (mean[b] ?? 0));
            }
        }
    }
    for (let a = 0; a < dim; a += 1) {
        for (let b = 0; b < dim; b += 1) cov[a]![b] = (cov[a]?.[b] ?? 0) / n;
    }
    return cov;
}

function quadraticForm(z: number[], omega: number[][]): number {
    const inverse = invert(omega);
    let total = 0;
    for (let a = 0; a < z.length; a += 1) {
        for (let b = 0; b < z.length; b += 1) {
            total += (z[a] ?? 0) * (inverse[a]?.[b] ?? 0) * (z[b] ?? 0);
        }
    }
    return total;
}

function chiSquare4Survival(statistic: number): number {
    const value = Math.max(0, statistic);
    return Math.min(1, Math.max(0, Math.exp(-value / 2) * (1 + value / 2)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[]; y?: number[] } | null) ?? {};
    const x = Array.isArray(task.x) && task.x.length > 1 ? task.x.map(Number) : [1.2, 2, 2.4, 3.1, 4, 4.6];
    const y = Array.isArray(task.y) && task.y.length > 1 ? task.y.map(Number) : [2.1, 2.3, 3, 3.8, 4.2, 5.1];
    const n = x.length;
    const m = y.length;
    const pooled = [...x, ...y];
    const pooledMean = pooled.reduce((sum, value) => sum + value, 0) / pooled.length;
    const pooledSd = Math.sqrt(pooled.reduce((sum, value) => sum + (value - pooledMean) ** 2, 0) / pooled.length) || 1;
    const zx = x.map((value) => (value - pooledMean) / pooledSd);
    const zy = y.map((value) => (value - pooledMean) / pooledSd);
    const frequencies = [0.4, 0.8];

    const components = (sample: number[]): number[][] =>
        sample.map((value) => frequencies.flatMap((t) => [Math.cos(t * value), Math.sin(t * value)]));
    const ux = components(zx);
    const uy = components(zy);
    const meanOf = (vectors: number[][]): number[] =>
        Array.from({ length: vectors[0]?.length ?? 0 }, (_v, j) => vectors.reduce((sum, vector) => sum + (vector[j] ?? 0), 0) / Math.max(1, vectors.length));
    const mx = meanOf(ux);
    const my = meanOf(uy);
    const z = mx.map((value, j) => value - (my[j] ?? 0));

    const covX = covariance(ux);
    const covY = covariance(uy);
    const omega = covX.map((row, a) =>
        row.map((value, b) => value / n + (covY[a]?.[b] ?? 0) / m + (a === b ? 1e-9 : 0)),
    );
    const scale = (n * m) / (n + m);
    const statistic = scale * quadraticForm(z, omega);
    const pValue = chiSquare4Survival(statistic);

    const barValues = [...mx.slice(0, 2), ...my.slice(0, 2), ...mx.slice(2, 4), ...my.slice(2, 4)];
    const barLabels = ["cos1 x", "sin1 x", "cos1 y", "sin1 y", "cos2 x", "sin2 x", "cos2 y", "sin2 y"];

    let step = 0;
    let revealed = 0;
    let showStat = false;
    let showP = false;

    const entities = (): VisualEntity[] => {
        const bars: VisualEntity[] = barValues.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar",
            label: `${barLabels[index]}=${value.toFixed(3)}`,
            value,
            state: (index < revealed ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, component: barLabels[index] ?? "" },
        }));
        bars.push({
            id: "bar-w",
            type: "bar",
            label: `W=${statistic.toFixed(3)}`,
            value: statistic,
            state: showStat ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: barValues.length, component: "statistic" },
        });
        bars.push({
            id: "bar-p",
            type: "bar",
            label: `p=${pValue.toFixed(4)}`,
            value: pValue,
            state: showP ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: barValues.length + 1, component: "pValue" },
        });
        return bars;
    };

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        n,
        m,
        frequencies,
        zx,
        zy,
        meansX: mx,
        meansY: my,
        difference: z,
        omega,
        statistic,
        pValue,
        degreesOfFreedom: 4,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: entities(),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: meta(),
    });

    yield frame(`Standardize the pooled data (mean ${pooledMean.toFixed(3)}, sd ${pooledSd.toFixed(3)}).`, 0);
    step += 1;

    yield frame(`Choose characteristic-function frequencies ${frequencies.join(" and ")}.`, 1);
    step += 1;

    for (let k = 0; k < frequencies.length; k += 1) {
        for (let sample = 0; sample < 2; sample += 1) {
            revealed += 2;
            const means = sample === 0 ? mx : my;
            yield frame(`At t = ${frequencies[k]}: sample ${sample === 0 ? "x" : "y"} has cosine mean ${(means[2 * k] ?? 0).toFixed(3)} and sine mean ${(means[2 * k + 1] ?? 0).toFixed(3)}.`, 2);
            step += 1;
        }
    }

    yield frame(`Difference vector z = [${z.map((value) => value.toFixed(3)).join(", ")}].`, 3);
    step += 1;

    yield frame(`Estimate the covariance of z from both samples and add a tiny ridge.`, 4);
    step += 1;

    showStat = true;
    yield frame(`Quadratic form gives W = ${statistic.toFixed(4)}.`, 5);
    step += 1;

    showP = true;
    yield frame(`Chi-square tail with four degrees of freedom gives p = ${pValue.toFixed(4)}.`, 6);
    step += 1;

    yield frame(`Done: W = ${statistic.toFixed(4)} and p = ${pValue.toFixed(4)}.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two distributions differ if their characteristic functions differ somewhere. The empirical characteristic function at a frequency t is just the average of cos(tX) plus i times the average of sin(tX), which is cheap to compute for any sample. Comparing those averages between two samples, and weighting the comparison by how noisy each average is, gives a test that is sensitive to differences in location, scale, and shape at once.",
        invariants: [
            "Each empirical characteristic function has modulus at most one.",
            "The statistic is a nonnegative quadratic form because the covariance estimate is positive semidefinite.",
            "Swapping the two samples leaves the statistic unchanged.",
        ],
        correctness:
            "Under the null that both samples come from the same distribution, the difference of the empirical characteristic functions is centered at zero with covariance approximated by the sum of the two sample covariances divided by their sizes. Standardizing by that covariance and scaling by n m over n plus m gives an asymptotic chi-square with 2K degrees of freedom, where K is the number of frequencies. The p-value is the chi-square tail evaluated at the statistic.",
        complexityRationale:
            "Evaluating K frequencies over n plus m observations costs O((n + m) K). Estimating a 2K by 2K covariance and inverting it costs O(K^3), and the matrix occupies O(K^2) space.",
        uses: [
            "Comparing distributions without a normality assumption",
            "Detecting differences in shape that rank tests miss",
            "A smooth complement to Kolmogorov-Smirnov and energy-distance tests",
        ],
        references: [
            "Epps and Singleton, An Omnibus Test for the Two-Sample Problem, 1986",
            "Goerg and Kaiser, Nonparametric Testing of Distributions, 2009",
        ],
        workedExample:
            "For the two samples at t = 0.4, suppose sample x has cosine mean 0.62 and sine mean 0.18 while sample y has 0.41 and 0.05. The differences enter z, and the covariance matrix scales them by their uncertainty. A large standardized difference yields a large W and a small p-value.",
    },
    id: "epps-singleton-test",
    name: "Epps-Singleton Test",
    category: "statistics-probability",
    complexity: { time: "O((n + m) * K + K^3)", space: "O(K^2)" },
    defaultInput: {
        x: [1.2, 2, 2.4, 3.1, 4, 4.6],
        y: [2.1, 2.3, 3, 3.8, 4.2, 5.1],
    },
    visualType: "array",
    run,
    pseudocode: [
        "standardize the pooled observations",
        "choose two characteristic-function frequencies",
        "average the cosine and sine at each frequency per sample",
        "subtract the two empirical characteristic functions",
        "estimate the covariance of that difference",
        "form the quadratic form to get the statistic",
        "read the chi-square tail for the p-value",
        "done: report the statistic and p-value",
    ],
};

export default module;
