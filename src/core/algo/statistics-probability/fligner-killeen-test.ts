/**
 * fligner-killeen-test.ts - Robust Test for Homogeneity of Variances
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Fligner-Killeen test asks whether several groups have the same spread
 * without assuming normality. It centers each observation on its group
 * median, takes absolute values, ranks the pooled deviations, and converts
 * the ranks to normal scores with the inverse normal CDF. A one-way analysis
 * of variance on those scores becomes a chi-square statistic with k - 1
 * degrees of freedom. Because it works on ranks it is far less sensitive to
 * outliers and heavy tails than Bartlett's test, and it is more powerful than
 * the plain median test for shifted scales.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N log N) for N pooled observations, dominated by sorting for ranks
 *   Space: O(N) for deviations, ranks, and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observation is a row with columns group, value, deviation, rank, score.
 *   - The column currently being computed is yellow; earlier columns are blue.
 *   - meta carries every intermediate vector plus the statistic and p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Inverse standard normal CDF using the Acklam rational approximation. */
export function normalInv(p: number): number {
    if (p <= 0) {
        return -Infinity;
    }
    if (p >= 1) {
        return Infinity;
    }
    const a = [
        -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
        1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
    ];
    const b = [
        -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
        6.680131188771972e1, -1.328068155288572e1,
    ];
    const c = [
        -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
        -2.549732539343734, 4.374664141464968, 2.938163982698783,
    ];
    const d = [
        7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
        3.754408661907416,
    ];
    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    if (p < pLow) {
        const q = Math.sqrt(-2 * Math.log(p));
        return (
            (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
            ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
        );
    }
    if (p <= pHigh) {
        const q = p - 0.5;
        const r = q * q;
        return (
            ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
            (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
        );
    }
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return (
        -(((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
        ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
}

/** Regularized lower incomplete gamma P(a, x) by its power series. */
function gammaSeries(a: number, x: number): number {
    let sum = 1 / a;
    let term = sum;
    let ap = a;
    for (let n = 1; n < 500; n += 1) {
        ap += 1;
        term *= x / ap;
        sum += term;
        if (Math.abs(term) < Math.abs(sum) * 1e-15) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
}

/** Regularized upper incomplete gamma Q(a, x) by the Lentz continued fraction. */
function gammaContinuedFraction(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i < 500; i += 1) {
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
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-15) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}

/** Log-gamma via the Lanczos approximation. */
function lgamma(x: number): number {
    const cof = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = x;
    const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j += 1) {
        y += 1;
        ser += cof[j]! / y;
    }
    return -tmp + Math.log(2.5066282746310005 * ser / x);
}

/** Upper-tail chi-square probability P(X > x) for the given degrees of freedom. */
export function chiSquareUpper(df: number, x: number): number {
    if (x <= 0 || df <= 0) {
        return 1;
    }
    const a = df / 2;
    const z = x / 2;
    if (z < a + 1) {
        return 1 - gammaSeries(a, z);
    }
    return gammaContinuedFraction(a, z);
}

/** Median of a numeric sample. */
export function median(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    const sorted = [...values].sort((p, q) => p - q);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid]! : ((sorted[mid - 1]! + sorted[mid]!) / 2);
}

export interface FlignerResult {
    medians: number[];
    deviations: number[];
    ranks: number[];
    scores: number[];
    groupMeans: number[];
    statistic: number;
    df: number;
    pValue: number;
}

/** Full Fligner-Killeen computation on a list of groups. */
export function flignerKilleen(groups: number[][]): FlignerResult {
    const medians = groups.map(median);
    const flattened: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => {
        group.forEach((value) => flattened.push({ value, group: gi }));
    });
    const deviations = flattened.map((entry) => Math.abs(entry.value - (medians[entry.group] ?? 0)));
    // Keep the flattened order so groups of unequal length stay aligned.
    const ordered = flattened.map((entry, index) => ({ entry, index, deviation: deviations[index] ?? 0 }));
    const sorted = [...ordered].sort((p, q) => p.deviation - q.deviation);
    const ranks = new Array<number>(ordered.length).fill(0);
    let i = 0;
    while (i < sorted.length) {
        let j = i;
        while (j + 1 < sorted.length && Math.abs((sorted[j + 1]?.deviation ?? 0) - (sorted[i]?.deviation ?? 0)) < 1e-12) {
            j += 1;
        }
        const average = (i + j + 2) / 2;
        for (let k = i; k <= j; k += 1) {
            ranks[sorted[k]?.index ?? 0] = average;
        }
        i = j + 1;
    }
    const n = ordered.length;
    const scores = ranks.map((rank) => normalInv((rank - 0.5) / n));
    const overallMean = scores.reduce((sum, value) => sum + value, 0) / n;
    const groupMeans = groups.map((group, gi) => {
        const members = ordered.filter((item) => item.entry.group === gi).map((item) => item.index);
        if (members.length === 0) {
            return 0;
        }
        const total = members.reduce((sum, index) => sum + (scores[index] ?? 0), 0);
        return total / members.length;
    });
    let between = 0;
    let total = 0;
    groups.forEach((group, gi) => {
        const diff = (groupMeans[gi] ?? 0) - overallMean;
        between += group.length * diff * diff;
    });
    for (const score of scores) {
        total += (score - overallMean) ** 2;
    }
    const statistic = total > 0 ? ((n - 1) * between) / total : 0;
    const df = Math.max(1, groups.length - 1);
    const pValue = chiSquareUpper(df, statistic);
    return { medians, deviations, ranks, scores, groupMeans, statistic, df, pValue };
}

const FIELD_NAMES = ["group", "value", "deviation", "rank", "score"];

/** Build the observation table for a given stage. */
function makeCells(
    groups: number[][],
    result: FlignerResult,
    stage: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    let row = 0;
    groups.forEach((group, gi) => {
        group.forEach((value, index) => {
            const values = [
                gi,
                value,
                result.deviations[row] ?? 0,
                result.ranks[row] ?? 0,
                result.scores[row] ?? 0,
            ];
            for (let field = 0; field < 5; field += 1) {
                const state: EntityState = done
                    ? "sorted"
                    : field === stage
                      ? "comparing"
                      : field < stage
                        ? "visited"
                        : "idle";
                entities.push({
                    id: `obs-${row}-${field}`,
                    type: "cell",
                    label: field === 0 ? `${gi}` : (values[field] ?? 0).toFixed(4),
                    value: values[field] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, group: gi, index, field, name: FIELD_NAMES[field] ?? "" },
                });
            }
            row += 1;
        });
    });
    return entities;
}

/** The Fligner-Killeen generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: number[][] } | null) ?? {};
    const groups =
        Array.isArray(task.groups) && task.groups.length >= 2 && task.groups.every((g) => Array.isArray(g))
            ? task.groups
            : [
                  [1.1, 1.9, 2.2, 2.8, 3.1],
                  [0.5, 1.5, 2.5, 3.5, 4.0],
                  [1.0, 2.0, 2.2, 2.4, 3.0],
              ];
    const result = flignerKilleen(groups);
    const n = groups.reduce((sum, group) => sum + group.length, 0);

    const meta = (stage: number, done: boolean) => ({
        groups: groups.map((group) => [...group]),
        n,
        ...result,
        medians: [...result.medians],
        deviations: [...result.deviations],
        ranks: [...result.ranks],
        scores: [...result.scores],
        groupMeans: [...result.groupMeans],
        stage,
        done,
    });

    const stages: Array<{ line: number; text: string }> = [
        { line: 0, text: `Fligner-Killeen test on ${groups.length} groups with ${n} observations.` },
        { line: 1, text: `Group medians: ${result.medians.map((v) => v.toFixed(3)).join(", ")}.` },
        { line: 2, text: "Absolute deviations from each group median are formed." },
        { line: 3, text: "Pooled deviations are ranked, with ties sharing their average rank." },
        { line: 4, text: "Ranks are mapped to normal scores by the inverse normal CDF." },
        {
            line: 5,
            text: `Group mean scores: ${result.groupMeans.map((v) => v.toFixed(4)).join(", ")}.`,
        },
        { line: 6, text: `Chi-square statistic = ${result.statistic.toFixed(6)} on ${result.df} degree(s) of freedom.` },
        { line: 7, text: `Upper-tail p-value = ${result.pValue.toFixed(6)}.` },
    ];

    let step = 0;
    for (let s = 0; s < stages.length; s += 1) {
        const stage = stages[s]!;
        yield {
            stepNumber: step,
            entities: makeCells(groups, result, s <= 4 ? s : 4, false),
            edges: [],
            description: stage.text,
            codeLineNumber: stage.line,
            layout: "grid",
            meta: meta(s, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(groups, result, 5, true),
        edges: [],
        description:
            result.pValue < 0.05
                ? `Done: p = ${result.pValue.toFixed(6)} rejects equal variances across the groups.`
                : `Done: p = ${result.pValue.toFixed(6)} is consistent with equal variances across the groups.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: meta(8, true),
    };
}

/** The Fligner-Killeen module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Spread is easier to judge after removing each group's center, so the test looks at how far observations sit from their own median. Taking absolute values turns spread into a one-number summary per observation, and ranking the pooled summaries removes the influence of the underlying distribution. If some groups are genuinely wider, their ranks will be systematically larger, and an analysis of variance on normal scores detects that shift.",
        invariants: [
            "The deviations are nonnegative and each group's median deviation is centered at its own median.",
            "Ranks form a permutation of 1 through N with ties replaced by their average rank.",
            "The normal scores are symmetric around zero because the rank positions are symmetric.",
            "The statistic is nonnegative and has an approximate chi-square law with k - 1 degrees of freedom under the null.",
        ],
        correctness:
            "Under the null hypothesis all observations share one continuous distribution, so the pooled ranks are uniformly distributed over their positions regardless of the groups. The normal scores are then exchangeable across groups, and the between-group sum of squares divided by the total sum of squares is a classical analysis-of-variance ratio. Multiplying by N - 1 gives a statistic whose large-sample law is chi-square with k - 1 degrees of freedom, the standard Fligner-Killeen result. The p-value is the upper tail of that law.",
        complexityRationale:
            "Sorting N pooled deviations for ranks costs O(N log N), the remaining passes are linear, and the chi-square tail is a fixed number of continued-fraction terms. Storing the three N-vectors costs O(N).",
        uses: [
            "Checking the equal-variance assumption before an ANOVA",
            "Comparing measurement variability across instruments or sites",
            "Robust quality control when samples are skewed or contain outliers",
        ],
        references: [
            "Fligner and Killeen, Distribution-Free Two-Sample Tests for Scale, Journal of the American Statistical Association, 1976",
            "Conover, Johnson, and Johnson, A Comparative Study of Tests for Homogeneity of Variances, Technometrics, 1981",
            "Hollander, Wolfe, and Chicken, Nonparametric Statistical Methods, 3rd edition, Wiley, 2013",
        ],
        workedExample:
            "With three groups of five values, the group medians might be 2.2, 2.5, and 2.2. The widest group produces the largest absolute deviations, its members receive the highest ranks and normal scores, and its mean score exceeds the overall mean. Dividing the between-group sum of squares by the total gives a statistic near 6, and with two degrees of freedom the p-value is exp(-3), about 0.05.",
    },
    id: "fligner-killeen-test",
    name: "Fligner-Killeen Test",
    category: "statistics-probability",
    complexity: { time: "O(N log N)", space: "O(N)" },
    defaultInput: {
        groups: [
            [1.1, 1.9, 2.2, 2.8, 3.1],
            [0.5, 1.5, 2.5, 3.5, 4.0],
            [1.0, 2.0, 2.2, 2.4, 3.0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the groups of samples and concatenate them",
        "compute the median of each group",
        "form absolute deviations from each group median",
        "rank all deviations together, averaging ties",
        "map ranks to normal scores with the inverse normal CDF",
        "compute the mean score of each group and the overall mean",
        "form the chi-square statistic from the between-group and total sums of squares",
        "compute the upper-tail p-value from the chi-square distribution",
        "done: report the statistic and the p-value",
    ],
};

export default module;
