/**
 * kuiper-test.ts - Kuiper's Test for Circular Uniformity
 *
 * Kuiper's statistic is the sum of the largest positive and largest negative
 * gaps between the empirical and hypothesized distribution functions. Unlike
 * Kolmogorov-Smirnov it is invariant to the starting point, which makes it the
 * natural goodness-of-fit test for data on a circle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(x: number, mu: number, sigma: number): number {
    return 0.5 * (1 + erf((x - mu) / (Math.max(1e-9, sigma) * Math.SQRT2)));
}

function kuiperTail(lambda: number): number {
    if (lambda <= 0) return 1;
    // Kuiper's asymptotic tail: 2 sum (4 k^2 lambda^2 - 1) exp(-2 k^2 lambda^2).
    let total = 0;
    for (let k = 1; k <= 100; k += 1) {
        const squared = 2 * k * k * lambda * lambda;
        const term = (2 * squared - 1) * Math.exp(-squared);
        total += term;
        if (Math.abs(term) < 1e-15) break;
    }
    return Math.min(1, Math.max(0, 2 * total));
}

function cleanData(value: unknown): number[] {
    if (!Array.isArray(value) || value.length === 0) {
        return [0.12, 0.45, 0.33, 0.78, 0.55, 0.91, 0.27, 0.64, 0.05, 0.71];
    }
    return value.map((v) => Number(v) || 0).slice(0, 40);
}

function makeBars(sorted: number[], highlight: number, done: boolean): VisualEntity[] {
    return sorted.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === highlight) state = "pivot";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state,
            x: index,
            y: 0,
            width: 0,
            height: Math.abs(value) * 30 + 5,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { data?: number[]; distribution?: string; mu?: number; sigma?: number } | null) ??
        {};
    const data = cleanData(task.data);
    const distribution = task.distribution === "normal" ? "normal" : "uniform";
    const mu = Number(task.mu ?? 0) || 0;
    const sigma = Math.max(1e-6, Number(task.sigma ?? 1) || 1);
    const sorted = [...data].sort((a, b) => a - b);
    const n = sorted.length;
    const cdf = sorted.map((value) =>
        distribution === "normal" ? normalCdf(value, mu, sigma) : Math.min(1, Math.max(0, value)),
    );
    const ecdf = sorted.map((_, i) => (i + 1) / n);
    let dPlus = 0;
    let dMinus = 0;
    let dPlusIndex = 0;
    let dMinusIndex = 0;
    for (let i = 0; i < n; i += 1) {
        const plus = (i + 1) / n - (cdf[i] ?? 0);
        const minus = (cdf[i] ?? 0) - i / n;
        if (plus > dPlus) {
            dPlus = plus;
            dPlusIndex = i;
        }
        if (minus > dMinus) {
            dMinus = minus;
            dMinusIndex = i;
        }
    }
    const v = dPlus + dMinus;
    const lambda = (Math.sqrt(n) + 0.155 + 0.24 / Math.sqrt(n)) * v;
    const pValue = kuiperTail(lambda);
    let step = 0;

    const emit = (
        highlight: number,
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | number[]>,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(sorted, highlight, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                n,
                rows: 1,
                cols: n,
                sorted: [...sorted],
                ecdf: [...ecdf],
                cdf: [...cdf],
                dPlus,
                dMinus,
                v,
                lambda,
                pValue,
                dPlusIndex,
                dMinusIndex,
                distribution,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        -1,
        0,
        "sort",
        `Sort the ${n} sample values and fix the hypothesized ${distribution} distribution.`,
        {},
    );

    let runningPlus = 0;
    let runningMinus = 0;
    for (let i = 0; i < n; i += 1) {
        runningPlus = Math.max(runningPlus, (i + 1) / n - (cdf[i] ?? 0));
        runningMinus = Math.max(runningMinus, (cdf[i] ?? 0) - i / n);
        yield emit(
            i,
            1,
            "ecdf",
            `Value ${sorted[i]?.toFixed(3)}: empirical ${((i + 1) / n).toFixed(3)} versus hypothesized ${(cdf[i] ?? 0).toFixed(3)}.`,
            { runningPlus, runningMinus },
        );
    }

    yield emit(
        dPlusIndex,
        2,
        "d-plus",
        `Largest positive gap D+ is ${dPlus.toFixed(4)} at index ${dPlusIndex}.`,
        {},
    );
    yield emit(
        dMinusIndex,
        3,
        "d-minus",
        `Largest negative gap D- is ${dMinus.toFixed(4)} at index ${dMinusIndex}.`,
        {},
    );
    yield emit(-1, 4, "statistic", `Kuiper statistic V = D+ + D- = ${v.toFixed(4)}.`, {});
    yield emit(-1, 5, "lambda", `Small-sample correction gives lambda = ${lambda.toFixed(4)}.`, {});
    yield emit(-1, 6, "p-value", `Asymptotic tail series gives p-value ${pValue.toFixed(6)}.`, {});
    yield emit(
        -1,
        7,
        "done",
        `Done: V ${v.toFixed(4)} with p-value ${pValue.toFixed(6)}.`,
        {},
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Plot the sorted data against the distribution you expect. The largest gap above the expected curve and the largest gap below it each measure a kind of mismatch. Adding them gives Kuiper's statistic, which stays the same if you rotate the starting point of a circular sample.",
        invariants: [
            "The empirical distribution rises by exactly one over n at each sorted value.",
            "D plus and D minus are both nonnegative.",
            "The statistic V equals D plus plus D minus and lies between zero and two.",
        ],
        correctness:
            "For each sorted value the empirical CDF is i plus one over n and the hypothesized CDF is F of x. The maximum of their difference over all i is the sup norm on one side, and the maximum of F minus the lower empirical step is the other side. Their sum bounds the total variation between the two distributions from below, so a large V means the sample is unlikely under F.",
        complexityRationale:
            "Sorting costs O(n log n), and one pass over the sorted values computes both gaps and the statistic in O(n). The tail series has a bounded number of terms. Space is O(n) for the sorted sample and the CDF arrays.",
        uses: [
            "Testing uniformity of angles, directions, and times of day",
            "Goodness-of-fit on circular data where KS is start-dependent",
            "Checking whether a random number generator wraps correctly",
        ],
        references: [
            "Kuiper, Tests Concerning Random Points on a Circle, 1960",
            "Stephens, Use of the Kolmogorov-Smirnov, Cramer-von Mises and Related Statistics Without Extensive Tables, 1970",
        ],
        workedExample:
            "For sorted values 0.05 and 0.50 under a uniform hypothesis, the empirical values are 0.50 and 1.00. The positive gap is at most 0.45 and the negative gap is at most 0.05, so V is about 0.50 before the small-sample correction.",
    },
    id: "kuiper-test",
    name: "Kuiper's Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        data: [0.12, 0.45, 0.33, 0.78, 0.55, 0.91, 0.27, 0.64, 0.05, 0.71],
        distribution: "uniform",
    },
    visualType: "array",
    run,
    pseudocode: [
        "sort the sample",
        "for each sorted value compute the empirical CDF",
        "track the maximum of i over n minus F of x_i for D plus",
        "track the maximum of F of x_i minus i minus one over n for D minus",
        "set V to D plus plus D minus",
        "correct V for the sample size to get lambda",
        "sum the alternating exponential series for the p-value",
        "done: report V and the p-value",
    ],
};

export default module;
