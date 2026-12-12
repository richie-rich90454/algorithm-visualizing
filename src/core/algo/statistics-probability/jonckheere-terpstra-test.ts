/**
 * jonckheere-terpstra-test.ts - Jonckheere-Terpstra Ordered Trend Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Jonckheere-Terpstra test checks whether several independent groups are
 * ordered, for example whether a response tends to rise across increasing dose
 * levels. For every pair of groups it counts how often an observation from the
 * later group exceeds one from the earlier group, adds a half for ties, and
 * sums those counts into the statistic J. Under the null hypothesis all
 * observations are interchangeable, which gives a closed-form mean and
 * variance for J and a normal approximation for the one-sided p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) for N observations across all groups
 *   Space: O(N) for the observations and group labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, grouped in the given order.
 *   - The two groups being compared are yellow; earlier groups are green.
 *   - meta carries J, the pair counts, and the final z and p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface JtInput {
    groups?: number[][];
}

/** Standard normal CDF via the error function. */
function normalCdf(z: number): number {
    const sign = z < 0 ? -1 : 1;
    const a = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * a);
    const poly =
        (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    const erf = sign * (1 - poly * Math.exp(-a * a));
    return 0.5 * (1 + erf);
}

/** Build one bar per observation, tagged with its group. */
function makeBars(groups: number[][], active: number, completedPairs: number): VisualEntity[] {
    const bars: VisualEntity[] = [];
    groups.forEach((values, group) => {
        values.forEach((value, index) => {
            let state: EntityState = "idle";
            if (group === active || group === active + 1) {
                state = "comparing";
            } else if (group < active) {
                state = "sorted";
            }
            bars.push({
                id: `bar-${group}-${index}`,
                type: "bar",
                label: `${value}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { group, index },
            });
        });
    });
    if (completedPairs >= groups.length * (groups.length - 1) / 2) {
        return bars.map((bar) => ({ ...bar, state: "sorted" as EntityState }));
    }
    return bars;
}

/** The Jonckheere-Terpstra generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as JtInput | null) ?? {};
    const groups =
        Array.isArray(task.groups) && task.groups.length >= 2
            ? task.groups.map((group) =>
                  Array.isArray(group) ? group.filter((value): value is number => typeof value === "number" && Number.isFinite(value)) : [],
              )
            : [
                  [1, 2, 3],
                  [4, 5, 6],
                  [7, 8, 9],
              ];
    const sizes = groups.map((group) => group.length);
    const total = sizes.reduce((acc, value) => acc + value, 0);
    const sumSquares = sizes.reduce((acc, value) => acc + value * value, 0);
    const sumCubes = sizes.reduce((acc, value) => acc + value * value * value, 0);
    const mean = (total * total - sumSquares) / 4;
    const variance = (total * total * (2 * total + 3) - (2 * sumCubes + 3 * sumSquares)) / 72;
    const pairs = (groups.length * (groups.length - 1)) / 2;

    let j = 0;
    let step = 0;
    let pairIndex = 0;
    yield {
        stepNumber: step,
        entities: makeBars(groups, -1, 0),
        edges: [],
        description: `Read ${groups.length} ordered groups with ${total} observations in total.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { groups: groups.length, total, J: 0, mean, variance },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeBars(groups, -1, 0),
        edges: [],
        description: "Initialize the Mann-Whitney sum J to zero.",
        codeLineNumber: 1,
        layout: "array",
        meta: { groups: groups.length, total, J: 0, mean, variance },
    };
    step += 1;

    for (let i = 0; i < groups.length; i += 1) {
        for (let k = i + 1; k < groups.length; k += 1) {
            yield {
                stepNumber: step,
                entities: makeBars(groups, i, pairIndex),
                edges: [],
                description: `Compare group ${i} (size ${sizes[i]}) with group ${k} (size ${sizes[k]}).`,
                codeLineNumber: 2,
                layout: "array",
                meta: { groups: groups.length, total, J: j, pair: `${i}-${k}`, count: 0, mean, variance },
            };
            step += 1;

            let count = 0;
            for (const a of groups[i] ?? []) {
                for (const b of groups[k] ?? []) {
                    if (b > a) {
                        count += 1;
                    } else if (b === a) {
                        count += 0.5;
                    }
                }
            }
            yield {
                stepNumber: step,
                entities: makeBars(groups, i, pairIndex),
                edges: [],
                description: `Group ${k} exceeds group ${i} in ${count} weighted pair(s).`,
                codeLineNumber: 3,
                layout: "array",
                meta: { groups: groups.length, total, J: j, pair: `${i}-${k}`, count, mean, variance },
            };
            step += 1;

            j += count;
            pairIndex += 1;
            yield {
                stepNumber: step,
                entities: makeBars(groups, i, pairIndex),
                edges: [],
                description: `Add the count; J is now ${j}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { groups: groups.length, total, J: j, pair: `${i}-${k}`, count, mean, variance },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(groups, groups.length, pairs),
        edges: [],
        description: `Under the null hypothesis J has mean ${mean.toFixed(3)} and variance ${variance.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { groups: groups.length, total, J: j, mean, variance },
    };
    step += 1;

    const z = variance > 0 ? (j - mean) / Math.sqrt(variance) : 0;
    const pValue = Math.min(1, Math.max(0, 1 - normalCdf(z)));
    yield {
        stepNumber: step,
        entities: makeBars(groups, groups.length, pairs),
        edges: [],
        description: `Standardize to z = ${z.toFixed(4)}; the one-sided p-value is ${pValue.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { groups: groups.length, total, J: j, mean, variance, z, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(groups, groups.length, pairs),
        edges: [],
        description: `Finished: J = ${j}, z = ${z.toFixed(4)}, p = ${pValue.toFixed(5)} for an increasing trend.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { groups: groups.length, total, J: j, mean, variance, z, pValue, done: true },
    };
}

/** The Jonckheere-Terpstra module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a response really increases with dose, then almost every observation in a higher dose group should beat almost every observation in a lower one. The test simply counts those wins across all pairs of groups. A count far above what random shuffling would produce is evidence for an ordered trend, and it uses the order of the groups rather than treating them as interchangeable.",
        invariants: [
            "J only increases as pairs are processed; each pair contributes a nonnegative count.",
            "The expected value of J under the null depends only on the total sample size and the group sizes.",
            "A tie contributes exactly one half, so a tied pair is worth the average of a win and a loss.",
        ],
        correctness:
            "For a single pair of groups the count is the Mann-Whitney statistic, whose null mean is n_i n_k / 2. Summing over pairs gives mean (N^2 - sum n_i^2)/4. The pair counts are correlated because they share observations, and the standard covariance calculation collapses to variance (N^2 (2N+3) - sum n_i^2 (2n_i+3))/72. The standardized statistic is asymptotically normal, so the upper-tail probability of the normal distribution is a valid one-sided p-value.",
        complexityRationale:
            "Every observation in one group is compared with every observation in a later group, which is at most N squared comparisons. The observations themselves need only linear storage.",
        uses: [
            "Dose-response studies with ordered treatment levels",
            "Testing for an ordered alternative when a one-way ANOVA's normality is doubtful",
            "Gene expression ordered by disease stage",
        ],
        references: [
            "Terpstra, The Asymptotic Normality and Consistency of Kendall's Test against Trend, Indagationes Mathematicae, 1952",
            "Jonckheere, A Distribution-Free k-Sample Test against Ordered Alternatives, Biometrika, 1954",
        ],
        workedExample:
            "For three groups of three values 1 to 9 in increasing order, every one of the 27 cross-group pairs is a win, so J is 27. The null mean is 13.5 and the variance is 21, giving z about 2.95 and a one-sided p-value near 0.0016.",
    },
    id: "jonckheere-terpstra-test",
    name: "Jonckheere-Terpstra Test",
    category: "statistics-probability",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: {
        groups: [
            [1, 2, 3],
            [4, 5, 6],
            [7, 8, 9],
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the ordered groups of observations",
        "initialize the Mann-Whitney sum J to zero",
        "for each pair of groups i < j",
        "count the pairs where the later group's value is larger, half for ties",
        "add the count to J",
        "compute the mean and variance of J under the null hypothesis",
        "standardize to z and convert to a one-sided p-value",
        "done: report J, z, and the p-value",
    ],
};

export default module;
