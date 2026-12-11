/**
 * tukey-hsd.ts - Tukey HSD Pairwise Comparisons
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tukey's honestly significant difference procedure compares every pair of
 * group means after an analysis of variance. It pools the within-group
 * variance into MSE, converts a mean difference into the studentized range
 * statistic q, and compares it with a critical value. Equivalently, a pair is
 * significant when its mean difference exceeds the critical difference
 * HSD = qCritical * standard error. Tukey-Kramer uses the same formula for
 * unequal group sizes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N + k^2) for N observations in k groups
 *   Space: O(k) for the means, sizes, and variances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Group means appear as graph nodes.
 *   - Each pair gets an edge labeled with its standard error, q, or HSD.
 *   - Significant edges are marked as errors; the rest stay sorted.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TukeyInput {
    groups?: number[][];
    qCritical?: number;
}

interface PairResult {
    i: number;
    j: number;
    difference: number;
    se: number;
    q: number;
    hsd: number;
    significant: boolean;
}

function makeNodes(means: number[], sizes: number[], active: number[]): VisualEntity[] {
    return means.map((mean, index) => ({
        id: `group-${index}`,
        type: "node" as const,
        label: `G${index + 1} m=${mean.toFixed(2)}`,
        value: mean,
        state: (active.includes(index) ? "active" : "idle") as EntityState,
        x: index * 120,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, mean, size: sizes[index] ?? 0 },
    }));
}

function makeEdges(results: PairResult[], current: PairResult | null): VisualEdge[] {
    return results.map((result) => {
        const isCurrent = current !== null && current.i === result.i && current.j === result.j;
        const label = isCurrent
            ? `q=${Number.isFinite(result.q) ? result.q.toFixed(2) : "inf"} HSD=${result.hsd.toFixed(2)}`
            : result.significant
              ? "significant"
              : "n.s.";
        return {
            id: `edge-${result.i}-${result.j}`,
            sourceId: `group-${result.i}`,
            targetId: `group-${result.j}`,
            label,
            state: (result.significant ? "error" : "sorted") as EntityState,
            directed: false,
        };
    });
}

/** The Tukey HSD generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TukeyInput | null) ?? {};
    const groups = Array.isArray(task.groups) && task.groups.length > 0
        ? task.groups.map((group) =>
              Array.isArray(group)
                  ? group.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
                  : [],
          )
        : [
              [5.1, 4.9, 5.0, 5.2],
              [6.2, 6.0, 6.4, 6.1],
              [4.8, 5.2, 4.9, 5.0],
              [6.6, 6.9, 6.7, 6.8],
          ];
    const qCritical = typeof task.qCritical === "number" && task.qCritical > 0 ? task.qCritical : 4.53;

    const means = groups.map((group) =>
        group.length > 0 ? group.reduce((acc, value) => acc + value, 0) / group.length : 0,
    );
    const sizes = groups.map((group) => group.length);
    const variances = groups.map((group, index) => {
        if (group.length < 2) {
            return 0;
        }
        const mean = means[index] ?? 0;
        return group.reduce((acc, value) => acc + (value - mean) ** 2, 0) / (group.length - 1);
    });
    const total = sizes.reduce((acc, value) => acc + value, 0);
    const k = groups.length;
    const degreesOfFreedom = total - k;
    const mse = degreesOfFreedom > 0
        ? groups.reduce((acc, group, index) => acc + Math.max(0, group.length - 1) * (variances[index] ?? 0), 0) /
          degreesOfFreedom
        : 0;

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(means, sizes, []),
        edges: [],
        description: `Computed ${k} group means over ${total} observations.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { means, sizes, k, total },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(means, sizes, []),
        edges: [],
        description: `Pooled within-group variance MSE = ${mse.toFixed(6)} with ${degreesOfFreedom} degrees of freedom.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { mse, degreesOfFreedom, variances },
    };
    step += 1;

    const results: PairResult[] = [];

    for (let i = 0; i < k; i += 1) {
        for (let j = i + 1; j < k; j += 1) {
            const difference = Math.abs((means[i] ?? 0) - (means[j] ?? 0));
            const se = Math.sqrt((mse / 2) * (1 / Math.max(1, sizes[i] ?? 1) + 1 / Math.max(1, sizes[j] ?? 1)));
            const q = se > 0 ? difference / se : difference > 0 ? Infinity : 0;
            const hsd = qCritical * se;
            const significant = difference > hsd;

            const pair: PairResult = { i, j, difference, se, q, hsd, significant };
            results.push(pair);

            yield {
                stepNumber: step,
                entities: makeNodes(means, sizes, [i, j]),
                edges: makeEdges(results, pair),
                description: `Comparing group ${i + 1} and group ${j + 1}: mean difference ${difference.toFixed(3)}.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { i, j, difference },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeNodes(means, sizes, [i, j]),
                edges: makeEdges(results, pair),
                description: `Standard error = sqrt(${mse.toFixed(3)}/2 * (1/${sizes[i]} + 1/${sizes[j]})) = ${se.toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { i, j, se, mse },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeNodes(means, sizes, [i, j]),
                edges: makeEdges(results, pair),
                description: `q = ${difference.toFixed(3)} / ${se.toFixed(4)} = ${Number.isFinite(q) ? q.toFixed(4) : "infinity"}.`,
                codeLineNumber: 4,
                layout: "graph",
                meta: { i, j, q, difference, se },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeNodes(means, sizes, [i, j]),
                edges: makeEdges(results, pair),
                description: `Critical difference HSD = ${qCritical} * ${se.toFixed(4)} = ${hsd.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "graph",
                meta: { i, j, hsd, qCritical, se },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeNodes(means, sizes, [i, j]),
                edges: makeEdges(results, pair),
                description: significant
                    ? `Groups ${i + 1} and ${j + 1} differ: ${difference.toFixed(3)} exceeds HSD ${hsd.toFixed(4)}.`
                    : `Groups ${i + 1} and ${j + 1} do not differ: ${difference.toFixed(3)} is within HSD ${hsd.toFixed(4)}.`,
                codeLineNumber: 6,
                layout: "graph",
                meta: { i, j, significant, difference, hsd },
            };
            step += 1;
        }
    }

    const significantPairs = results.filter((result) => result.significant).map((result) => [result.i, result.j]);
    yield {
        stepNumber: step,
        entities: makeNodes(means, sizes, []),
        edges: makeEdges(results, null),
        description: `Done: ${significantPairs.length} of ${results.length} pairs are significantly different.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            significantPairs,
            pairs: results.map((result) => Number.isFinite(result.q) ? Number(result.q.toFixed(6)) : "infinity"),
        },
    };
}

/** The Tukey HSD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Comparing every pair of means with ordinary t-tests inflates the chance of a false positive, because there are many pairs. Tukey's procedure controls the error rate for the whole family at once by measuring every difference on a common yardstick, the pooled within-group standard error, and using one critical value from the studentized range distribution.",
        invariants: [
            "MSE is the weighted average of the group variances with degrees of freedom N minus k.",
            "For equal group sizes, every pair shares the same standard error.",
            "A pair is declared significant exactly when its absolute mean difference exceeds qCritical times its standard error.",
        ],
        correctness:
            "Under the null hypothesis that all groups share one normal mean with common variance, the studentized range of the k sample means divided by the pooled standard error follows the studentized range distribution with k and N minus k degrees of freedom. Tukey's test rejects a pair when its observed q exceeds the alpha critical value, which keeps the family-wise error rate at alpha. The Tukey-Kramer standard error with 1/n_i + 1/n_j is a conservative extension to unequal sizes.",
        complexityRationale:
            "Computing means and variances scans all N observations once. There are k choose 2 pairs and each costs constant work, so the pairwise phase is O(k^2). Only per-group summaries are stored.",
        uses: [
            "Post-hoc comparisons after a one-way ANOVA",
            "Finding which configurations of a benchmark differ",
            "Any multiple-comparison setting with balanced or mildly unbalanced groups",
        ],
        references: [
            "Tukey, Comparing Individual Means in the Analysis of Variance, Biometrics 1949",
            "Kramer, Extension of Multiple Range Tests to Group Means with Unequal Numbers of Replications, Biometrics 1956",
        ],
        workedExample:
            "With four groups whose means are 5.05, 6.18, 4.98, and 6.75 and MSE about 0.04, the standard error for pairs of size four is sqrt(0.02 * 0.5) = 0.1. The first and third groups differ by only 0.07, well inside the HSD for qCritical 4.53, while the first and fourth differ by 1.7, far outside it.",
    },
    id: "tukey-hsd",
    name: "Tukey HSD",
    category: "statistics-probability",
    complexity: { time: "O(N + k^2)", space: "O(k)" },
    defaultInput: {
        groups: [
            [5.1, 4.9, 5.0, 5.2],
            [6.2, 6.0, 6.4, 6.1],
            [4.8, 5.2, 4.9, 5.0],
            [6.6, 6.9, 6.7, 6.8],
        ],
        qCritical: 4.53,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the mean and size of every group",
        "compute the pooled within-group variance MSE",
        "for each pair of groups i < j",
        "compute the standard error se = sqrt(MSE/2 * (1/n_i + 1/n_j))",
        "compute q = |mean_i - mean_j| / se",
        "compute the critical difference HSD = qCritical * se",
        "mark the pair significant when |mean_i - mean_j| > HSD",
        "done: report which pairs differ",
    ],
};

export default module;
