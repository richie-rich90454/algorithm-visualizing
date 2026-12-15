/**
 * mann-kendall-trend-test.ts - Mann-Kendall Trend Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Mann-Kendall test checks for a monotone trend in a time-ordered series
 * without assuming a distribution. For every pair of times it records whether
 * the later value is larger, smaller, or tied, and sums those signs into S.
 * Under the null hypothesis of exchangeability S has mean zero and a variance
 * that depends only on the sample size and the tie pattern, so the standardized
 * value Z is approximately standard normal. Kendall's tau is S divided by the
 * total number of pairs. A large positive Z signals an increasing trend.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n observations compared pairwise
 *   Space: O(1) beyond the stored series
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each observation is a bar whose height is its value.
 *   - During the sweep the current pivot is highlighted while later values are
 *     compared against it, and S is reported after each pivot.
 *   - Meta records S, the tie-corrected variance, Z, the p-value, and tau.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TrendInput {
    series?: number[];
    length?: number;
    trend?: number;
    noise?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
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

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26). */
function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
        t *
        (0.254829592 +
            t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return 0.5 * (1 + sign * (1 - poly * Math.exp(-z * z)));
}

function sign(value: number): number {
    return value > 0 ? 1 : value < 0 ? -1 : 0;
}

function bars(series: number[], states: EntityState[]): VisualEntity[] {
    return series.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Mann-Kendall generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TrendInput | null) ?? {};
    const random = mulberry32(typeof task.seed === "number" ? Math.floor(task.seed) : 21);
    const length = Math.max(5, Math.min(20, typeof task.length === "number" ? Math.floor(task.length) : 12));
    const trend = typeof task.trend === "number" ? task.trend : 0.25;
    const noise = typeof task.noise === "number" && task.noise > 0 ? task.noise : 1;
    const series =
        Array.isArray(task.series) && task.series.length >= 3
            ? task.series.map((value) => Number(value) || 0)
            : Array.from({ length }, (_, index) => {
                  const u1 = Math.max(1e-12, random());
                  const u2 = random();
                  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
                  return trend * index + noise * z;
              });
    const n = series.length;

    let s = 0;
    const counts = new Map<number, number>();
    for (const value of series) {
        counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    let tieTerm = 0;
    for (const count of counts.values()) {
        tieTerm += count * (count - 1) * (2 * count + 5);
    }
    const variance = (n * (n - 1) * (2 * n + 5) - tieTerm) / 18;

    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "idle")),
        edges: [],
        description: `Read a series of ${n} observations and prepare to compare every pair.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, S: 0, variance: 0, series },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "active")),
        edges: [],
        description: "Start the concordance score at zero.",
        codeLineNumber: 1,
        layout: "array",
        meta: { n, S: 0, variance: 0, series },
    };
    step += 1;

    for (let i = 0; i < n - 1; i += 1) {
        yield {
            stepNumber: step,
            entities: bars(
                series,
                series.map((_, index) => (index === i ? "pivot" : index > i ? "comparing" : "visited")),
            ),
            edges: [],
            description: `Compare observation ${i + 1} with every later observation.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, S: s, variance: 0, pivot: i, series },
        };
        step += 1;

        for (let j = i + 1; j < n; j += 1) {
            s += sign((series[j] ?? 0) - (series[i] ?? 0));
        }
        yield {
            stepNumber: step,
            entities: bars(
                series,
                series.map((_, index) => (index <= i ? "sorted" : "idle")),
            ),
            edges: [],
            description: `After pivot ${i + 1} the running score is S = ${s}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, S: s, variance: 0, pivot: i, series },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "visited")),
        edges: [],
        description: `Correct the variance for ties: Var(S) = ${variance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, S: s, variance, tieTerm, series },
    };
    step += 1;

    const z = variance === 0 ? 0 : s > 0 ? (s - 1) / Math.sqrt(variance) : s < 0 ? (s + 1) / Math.sqrt(variance) : 0;
    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "comparing")),
        edges: [],
        description: `Standardize with the continuity correction: Z = ${z.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, S: s, variance, z, series },
    };
    step += 1;

    const pValue = Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(z)))));
    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "highlight")),
        edges: [],
        description: `The two-sided p-value is ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, S: s, variance, z, pValue, series },
    };
    step += 1;

    const pairs = (n * (n - 1)) / 2;
    const tau = pairs === 0 ? 0 : s / pairs;
    yield {
        stepNumber: step,
        entities: bars(series, series.map(() => "path")),
        edges: [],
        description: `Done: Kendall's tau is ${tau.toFixed(4)}, indicating ${s > 0 ? "an increasing" : s < 0 ? "a decreasing" : "no"} trend.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, S: s, variance, z, pValue, tau, pairs, series },
    };
}

/** The Mann-Kendall module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A trend means later observations tend to be larger (or smaller) than earlier ones. Instead of fitting a line, the Mann-Kendall test inspects every pair: a later value above the earlier one adds one, below subtracts one, and a tie adds nothing. A large positive sum means the series climbs, a large negative one means it falls, and the spread of that sum under random ordering tells you when the result is too large to be luck.",
        invariants: [
            "The score S lies between -n(n-1)/2 and n(n-1)/2.",
            "Reversing the order of the series flips the sign of S.",
            "The tie correction only shrinks the variance, never the score.",
        ],
        correctness:
            "Under the null hypothesis the observations are exchangeable, so each pair's sign is equally likely to be positive or negative and S has mean zero. Counting the covariance of the pair indicators gives Var(S) = [n(n-1)(2n+5) - sum t(t-1)(2t+5)]/18, where the sum runs over tie groups. The continuity correction shifts S toward zero by one, and the central limit theorem makes Z approximately standard normal for moderate n. The two-sided p-value is twice the upper normal tail, and Kendall's tau is S over the pair count.",
        complexityRationale:
            "Every pair is examined once, so the sweep is O(n^2) time. The running score, the tie counts, and the variance are a constant number of values, so space is O(1) beyond the series itself.",
        uses: [
            "Detecting trends in river flow and water quality",
            "Monitoring sensor drift over time",
            "Checking for monotone change in environmental data",
        ],
        references: [
            "Mann, Nonparametric Tests Against Trend, Econometrica, 1945",
            "Kendall, Rank Correlation Methods, 4th edition, 1975",
            "Hirsch and Slack, A Nonparametric Trend Test for Seasonal Data, Water Resources Research, 1984",
        ],
        workedExample:
            "For the series 1, 3, 2, 5 every pair is counted: (1,3) +1, (1,2) +1, (1,5) +1, (3,2) -1, (3,5) +1, (2,5) +1, giving S = 4. With n = 4 and no ties the variance is 4 * 3 * 13 / 18 = 8.667, so Z = 3 / 2.944 = 1.019 and the two-sided p-value is about 0.308.",
    },
    id: "mann-kendall-trend-test",
    name: "Mann-Kendall Trend Test",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(1)" },
    defaultInput: { length: 12, trend: 0.25, noise: 1, seed: 21 },
    visualType: "array",
    run,
    pseudocode: [
        "read the time-ordered series of n observations",
        "initialize the concordance score S to zero",
        "for each earlier time i, compare it with every later time j",
        "add +1, -1, or 0 according to the sign of x_j - x_i",
        "correct the variance of S for ties",
        "standardize with the continuity correction to get Z",
        "compute the two-sided p-value from the normal tail",
        "done: report S, Z, the p-value, and Kendall's tau",
    ],
};

export default module;
