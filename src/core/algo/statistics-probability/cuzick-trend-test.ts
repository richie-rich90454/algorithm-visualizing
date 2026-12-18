/**
 * cuzick-trend-test.ts - Cuzick's Test for Trend
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Cuzick's test checks whether a measurement tends to increase or decrease
 * across ordered groups. All observations are pooled and ranked, the ordered
 * groups receive increasing scores, and the test statistic is the sum over
 * groups of score times rank sum. Under the null hypothesis of no trend the
 * ranks are exchangeable, so the statistic has a known permutation mean and
 * variance and can be standardized into a z-score with a two-sided p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to rank n observations, then O(n) to accumulate
 *   Space: O(n) for the ranks and per-group sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per observation, grouped in the original order, labeled with
 *     its value and pooled rank.
 *   - The group currently being accumulated is active.
 *   - The final frame reports the statistic, z-score, and p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Error function by the Abramowitz-Stegun 7.1.26 approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const p = 0.3275911;
    const t = 1 / (1 + p * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Two-sided normal p-value. */
function twoSided(z: number): number {
    return Math.max(0, Math.min(1, 1 - erf(Math.abs(z) / Math.SQRT2)));
}

interface Observation {
    value: number;
    group: number;
    rank: number;
}

function makeBars(
    observations: Observation[],
    scores: number[],
    currentGroup: number,
    ranked: boolean,
    accumulated: number,
): VisualEntity[] {
    const min = Math.min(...observations.map((o) => o.value));
    return observations.map((obs, index) => {
        let state: EntityState = "idle";
        if (obs.group === currentGroup && currentGroup >= 0)
            state = obs.group <= accumulated ? "sorted" : "active";
        if (!ranked) state = "idle";
        return {
            id: `obs-${index}`,
            type: "bar" as const,
            label: ranked ? `v ${obs.value} r ${obs.rank}` : `v ${obs.value}`,
            value: obs.value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: Math.max(8, (obs.value - min + 1) * 12),
            metadata: { group: obs.group, score: scores[obs.group] ?? 0, rank: obs.rank },
        };
    });
}

/** The Cuzick trend generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: number[][]; scores?: number[] } | null) ?? {};
    const groups: number[][] = task.groups ?? [
        [12, 15, 11],
        [14, 18, 16],
        [19, 22, 20],
        [24, 21, 26],
    ];
    const scores: number[] =
        Array.isArray(task.scores) && task.scores.length === groups.length
            ? task.scores.map(Number)
            : groups.map((_, index) => index + 1);
    const observations: Observation[] = [];
    groups.forEach((values, group) =>
        values.forEach((value) => observations.push({ value, group, rank: 0 })),
    );
    const n = observations.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, false, -1),
        edges: [],
        description: `Read ${groups.length} ordered groups with ${n} observations in total.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, groups: groups.length, scores, ranks: observations.map(() => 0) },
    };
    step += 1;

    const order = observations
        .map((_, index) => index)
        .sort((a, b) => observations[a]!.value - observations[b]!.value || a - b);
    let position = 0;
    while (position < n) {
        let end = position;
        while (
            end + 1 < n &&
            observations[order[end + 1]!]!.value === observations[order[position]!]!.value
        )
            end += 1;
        const midrank = (position + 1 + end + 1) / 2;
        for (let index = position; index <= end; index += 1)
            observations[order[index]!]!.rank = midrank;
        position = end + 1;
    }
    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, -1),
        edges: [],
        description: `Pooled and ranked: ties share their average rank, from ${Math.min(...observations.map((o) => o.rank))} to ${Math.max(...observations.map((o) => o.rank))}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, groups: groups.length, scores, ranks: observations.map((o) => o.rank) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, -1),
        edges: [],
        description: `Assign increasing scores ${scores.join(", ")} to the ordered groups.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, groups: groups.length, scores, ranks: observations.map((o) => o.rank) },
    };
    step += 1;

    const rankSums = groups.map(() => 0);
    for (let group = 0; group < groups.length; group += 1) {
        for (const obs of observations) if (obs.group === group) rankSums[group]! += obs.rank;
        yield {
            stepNumber: step,
            entities: makeBars(observations, scores, group, true, group),
            edges: [],
            description: `Group ${group + 1} (score ${scores[group]}): rank sum ${rankSums[group]!.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                n,
                groups: groups.length,
                scores,
                rankSums: [...rankSums],
                ranks: observations.map((o) => o.rank),
            },
        };
        step += 1;
    }

    const T = rankSums.reduce((acc, sum, group) => acc + sum * scores[group]!, 0);
    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, groups.length),
        edges: [],
        description: `Statistic T = sum of score times rank sum = ${T.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, scores, rankSums: [...rankSums], T },
    };
    step += 1;

    const meanA =
        n > 0
            ? scores.reduce((acc, score, group) => acc + score * groups[group]!.length, 0) / n
            : 0;
    const meanR = n > 0 ? observations.reduce((acc, obs) => acc + obs.rank, 0) / n : 0;
    const varA = observations.reduce((acc, obs) => acc + (scores[obs.group]! - meanA) ** 2, 0);
    const varR = observations.reduce((acc, obs) => acc + (obs.rank - meanR) ** 2, 0);
    const expected = n * meanA * meanR;
    const variance = n > 1 ? (varA * varR) / (n - 1) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, groups.length),
        edges: [],
        description: `Under the null: expected T = ${expected.toFixed(3)}, variance = ${variance.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, T, expected, variance, meanA, meanR },
    };
    step += 1;

    const z = variance > 0 ? (T - expected) / Math.sqrt(variance) : 0;
    const pValue = twoSided(z);
    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, groups.length),
        edges: [],
        description: `Standardized z = ${z.toFixed(4)}; two-sided p-value = ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, T, expected, variance, z, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(observations, scores, -1, true, groups.length),
        edges: [],
        description: `Done: ${pValue < 0.05 ? "reject" : "do not reject"} the null of no trend at the 5 percent level (p = ${pValue.toFixed(4)}).`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, T, expected, variance, z, pValue, significant: pValue < 0.05, final: true },
    };
}

/** The Cuzick trend test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a measurement really tends to rise across ordered groups, high ranks should cluster in the high-scored groups. Cuzick's statistic multiplies each group's rank sum by its score and adds them up, so a positive trend produces a large total. Comparing that total with its permutation mean in units of its standard deviation gives a z-score and a p-value.",
        invariants: [
            "Every pooled observation has exactly one rank, and tied values share their average rank.",
            "The sum of all group rank sums equals n(n+1)/2.",
            "Under the null the expected statistic is n times the mean score times the mean rank.",
        ],
        correctness:
            "Under the null the group labels are exchangeable, so the scores are randomly paired with the fixed ranks. For such a random pairing the mean of the statistic is n times the product of the means and its variance is the product of the two sum-of-squares divided by n - 1. Standardizing gives an asymptotically standard normal z, and the two-sided p-value follows from the normal tail.",
        complexityRationale:
            "Sorting the pooled values costs O(n log n) and assigning midranks is linear. Accumulating rank sums and the mean and variance terms each visit the observations a constant number of times, so the total beyond sorting is O(n).",
        uses: [
            "Detecting dose-response trends in clinical and toxicology studies",
            "Testing ordered categorical effects in epidemiology",
            "Any rank-based alternative to a linear trend test with ties",
        ],
        references: [
            "Cuzick, A Wilcoxon-type Test for Trend, 1985",
            "Hollander, Wolfe, and Chicken, Nonparametric Statistical Methods, Chapter 6",
        ],
        workedExample:
            "For three groups with values 1, 2; 3, 4; 6, 7 the pooled ranks are 1 through 6. Scores 1, 2, 3 give rank sums 3, 7, 11 and T = 50, well above the null expectation of 42, so z is positive and the p-value is small.",
    },
    id: "cuzick-trend-test",
    name: "Cuzick Trend Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        groups: [
            [12, 15, 11],
            [14, 18, 16],
            [19, 22, 20],
            [24, 21, 26],
        ],
        scores: [1, 2, 3, 4],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the ordered groups and their observations",
        "pool the observations and assign midranks, averaging tied ranks",
        "assign increasing scores to the groups in order",
        "for each group accumulate its score times its rank sum",
        "T = sum over groups of score times rank sum",
        "compute the permutation expectation and variance under the null",
        "standardize z = (T - E) / sqrt(Var) and form the two-sided p-value",
        "report T, z, and p; reject the null of no trend when p is small",
    ],
};

export default module;
