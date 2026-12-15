/**
 * van-der-waerden-test.ts - Van der Waerden Normal Scores Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Van der Waerden test compares several groups without assuming normal
 * data, yet it is almost as powerful as the analysis of variance when the data
 * really are normal. It pools every observation, ranks them, and replaces each
 * rank by the matching quantile of the standard normal distribution. Each group
 * then gets an average score, and the weighted sum of squared group means,
 * scaled by the total score variance, becomes a chi-square statistic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n * I) for n observations and I bisection steps
 *   Space: O(n + k) for the pooled ranks and group scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid lists each group with its size, score sum, and mean score.
 *   - The group being scored is yellow; finished rows are green.
 *   - meta carries every rank, every normal score, and the final statistic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GROUPS = [
    [5, 7, 6, 8],
    [9, 11, 10],
    [13, 12, 15, 14],
];

const LANCZOS = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.001208650973866179,
    -0.000005395239384953,
];

/** Log-gamma via the Lanczos approximation. */
function logGamma(x: number): number {
    let y = x;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let series = 1.000000000190015;
    for (let j = 0; j < LANCZOS.length; j += 1) {
        y += 1;
        series += (LANCZOS[j] ?? 0) / y;
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

/** Regularized upper incomplete gamma Q(a, x), the chi-square tail. */
function gammaQ(a: number, x: number): number {
    if (x <= 0) {
        return 1;
    }
    const gln = logGamma(a);
    if (x < a + 1) {
        let ap = a;
        let sum = 1 / a;
        let del = sum;
        for (let n = 1; n <= 500; n += 1) {
            ap += 1;
            del *= x / ap;
            sum += del;
            if (Math.abs(del) < Math.abs(sum) * 1e-14) {
                break;
            }
        }
        return 1 - sum * Math.exp(-x + a * Math.log(x) - gln);
    }
    let b = x + 1 - a;
    let c = 1 / 1e-300;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 500; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < 1e-300) {
            d = 1e-300;
        }
        c = b + an / c;
        if (Math.abs(c) < 1e-300) {
            c = 1e-300;
        }
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-14) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
}

/** Standard normal CDF via the Abramowitz-Stegun polynomial. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const density = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const tail =
        density *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
}

/** Standard normal quantile by bisection on the CDF. */
function normalQuantile(p: number): number {
    let low = -8;
    let high = 8;
    for (let i = 0; i < 80; i += 1) {
        const mid = (low + high) / 2;
        if (normalCdf(mid) < p) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return (low + high) / 2;
}

/** Build the group table with one active row. */
function makeTable(
    labels: string[][],
    values: number[][],
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < labels.length; row += 1) {
        const cells = labels[row] ?? [];
        for (let col = 0; col < cells.length; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: cells[col] ?? "",
                value: values[row]?.[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

/** The Van der Waerden generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: number[][] } | null) ?? {};
    const source = Array.isArray(task.groups) && task.groups.length >= 2 ? task.groups : DEFAULT_GROUPS;
    const groups = source.map((group) =>
        (Array.isArray(group) ? group : [])
            .map((value) => Number(value))
            .filter((value) => Number.isFinite(value)),
    );
    const k = groups.length;
    const sizes = groups.map((group) => group.length);
    const pooled: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => group.forEach((value) => pooled.push({ value, group: gi })));
    pooled.sort((a, b) => a.value - b.value);
    const n = pooled.length;

    const ranks = new Array<number>(n).fill(0);
    let cursor = 0;
    while (cursor < n) {
        let last = cursor;
        while (last + 1 < n && pooled[last + 1]?.value === pooled[cursor]?.value) {
            last += 1;
        }
        const average = (cursor + last + 2) / 2;
        for (let index = cursor; index <= last; index += 1) {
            ranks[index] = average;
        }
        cursor = last + 1;
    }

    const scores = ranks.map((rank) => normalQuantile(rank / (n + 1)));
    const scoreSums = new Array<number>(k).fill(0);
    pooled.forEach((observation, index) => {
        scoreSums[observation.group] = (scoreSums[observation.group] ?? 0) + (scores[index] ?? 0);
    });
    const meanScores = sizes.map((size, gi) => (size > 0 ? (scoreSums[gi] ?? 0) / size : 0));
    const scoreSquares = scores.reduce((sum, score) => sum + score * score, 0);
    const s2 = n > 1 ? scoreSquares / (n - 1) : 1;
    const weighted = sizes.reduce((sum, size, gi) => sum + size * (meanScores[gi] ?? 0) ** 2, 0);
    const statistic = s2 > 0 ? weighted / s2 : 0;
    const df = Math.max(1, k - 1);
    const pValue = Math.min(1, Math.max(0, gammaQ(df / 2, statistic / 2)));

    const labels = groups.map((group, gi) => [
        `G${gi + 1}`,
        String(sizes[gi] ?? 0),
        `sum ${(scoreSums[gi] ?? 0).toFixed(3)}`,
        `mean ${(meanScores[gi] ?? 0).toFixed(3)}`,
    ]);
    const values = groups.map((_group, gi) => [
        gi + 1,
        sizes[gi] ?? 0,
        Number((scoreSums[gi] ?? 0).toFixed(6)),
        Number((meanScores[gi] ?? 0).toFixed(6)),
    ]);

    const meta = (phase: string, extra: Record<string, number | string | number[] | boolean> = {}) => ({
        phase,
        n,
        k,
        df,
        ranks: [...ranks],
        scores: scores.map((score) => Number(score.toFixed(6))),
        scoreSums: scoreSums.map((value) => Number(value.toFixed(6))),
        meanScores: meanScores.map((value) => Number(value.toFixed(6))),
        s2: Number(s2.toFixed(6)),
        statistic: Number(statistic.toFixed(6)),
        pValue: Number(pValue.toFixed(8)),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Read ${k} groups with ${n} observations in total.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("setup"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: "Sorted the pooled values and assigned average ranks to ties.",
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("ranks"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Mapped every rank r to the normal quantile of r/(n+1), from ${(scores[0] ?? 0).toFixed(3)} to ${(scores[n - 1] ?? 0).toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta("scores"),
    };
    step += 1;

    for (let gi = 0; gi < k; gi += 1) {
        yield {
            stepNumber: step,
            entities: makeTable(labels, values, gi, false),
            edges: [],
            description: `Group ${gi + 1}: score sum ${(scoreSums[gi] ?? 0).toFixed(3)}, mean score ${(meanScores[gi] ?? 0).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("group", { activeGroup: gi }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Total score variance S2 = ${s2.toFixed(4)} from ${scoreSquares.toFixed(4)} squared scores.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta("variance"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Weighted group means give the statistic T = ${statistic.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta("statistic"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, false),
        edges: [],
        description: `Under the null hypothesis T is chi-square with ${df} degrees of freedom, so p = ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta("p-value"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, values, -1, true),
        edges: [],
        description: `Done: ${pValue < 0.05 ? "reject" : "do not reject"} the null hypothesis at the 5 percent level.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta("done", { reject: pValue < 0.05 }),
    };
}

/** The Van der Waerden test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of working with the raw values, replace each one by its rank and then by the value a normal sample would typically have at that rank. This converts ranks into familiar z-like scores. If the groups really differ, their average scores will be far from zero in a consistent direction, and the weighted sum of squared group means will be large compared with the natural spread of the scores.",
        invariants: [
            "The scores are increasing in the rank, so they preserve the order of the pooled data.",
            "Each observation contributes exactly one score, and the group sizes sum to n.",
            "The statistic is nonnegative and equals zero only when every group mean score is zero.",
        ],
        correctness:
            "Under the null hypothesis the group labels are exchangeable across the pooled scores, so each group's mean score has expectation zero and variance S2 over its size, where S2 estimates the score variance. Summing size times squared mean over groups and dividing by S2 gives a quadratic form in exchangeable scores whose large-sample distribution is chi-square with k-1 degrees of freedom. The normal score transform is a monotone function of the ranks, and the resulting test is locally most powerful against normal shifts, which explains its efficiency.",
        complexityRationale:
            "Sorting n observations costs O(n log n). Each of the n quantiles is found by bisection, which costs O(I) evaluations of the normal CDF for a fixed number of steps I, giving O(n I) after the sort. The rank, score, and group arrays each hold O(n + k) values.",
        uses: [
            "A robust alternative to one-way analysis of variance",
            "Comparing treatments with ordered but non-normal outcomes",
            "Analyzing small samples where normality is questionable but power matters",
        ],
        references: [
            "Van der Waerden, Order Tests for the Two-Sample Problem and Their Power, Indagationes Mathematicae, 1952",
            "Conover, Practical Nonparametric Statistics, Chapter 6",
        ],
        workedExample:
            "With the groups [5, 7, 6, 8], [9, 11, 10], and [13, 12, 15, 14] the eleven pooled values are already ordered. The lowest group collects the smallest ranks, so its mean normal score is negative, while the highest group collects the largest ranks and a positive mean score. The weighted sum is large enough that the chi-square tail on two degrees of freedom is far below 0.05.",
    },
    id: "van-der-waerden-test",
    name: "Van der Waerden Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n + n * I)", space: "O(n + k)" },
    defaultInput: { groups: DEFAULT_GROUPS },
    visualType: "grid",
    run,
    pseudocode: [
        "read k groups and pool their observations",
        "sort the pooled values and assign average ranks to ties",
        "score each rank r as the normal quantile of r/(n+1)",
        "compute each group's score sum and mean score",
        "estimate the score variance S2 = sum of squares / (n-1)",
        "T = sum over groups of size * mean score^2 / S2",
        "p = chi-square upper tail of T with k-1 degrees of freedom",
        "done: reject the null hypothesis when p is below alpha",
    ],
};

export default module;
