/**
 * dunn-test.ts - Dunn's Pairwise Rank Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dunn's test follows up a Kruskal-Wallis result by comparing every pair of
 * groups. All observations are pooled and ranked, tied values receive their
 * average rank, and each group gets a mean rank. For a pair of groups the
 * difference of mean ranks is divided by a standard error built from the
 * tie-corrected rank variance and the two group sizes. The resulting z score
 * becomes a two-sided p-value, which is multiplied by the number of pairs to
 * control the family-wise error rate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + k^2) for n observations in k groups
 *   Space: O(n + k^2) for the pooled ranks and pairwise results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid lists group rows (size, mean rank) and pair rows (z, p, adjusted p).
 *   - The row being computed is yellow; finished rows are green.
 *   - meta carries every rank, the variance, and all pairwise statistics.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GROUPS = [
    [12, 15, 18, 11, 14],
    [20, 22, 19, 24],
    [30, 28, 35, 32, 27],
];

/** Standard normal CDF via the Abramowitz-Stegun 7.1.26 polynomial. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const density = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const tail =
        density *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
}

/** Build the report table with one active row. */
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

/** The Dunn test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: number[][]; alpha?: number } | null) ?? {};
    const source = Array.isArray(task.groups) && task.groups.length >= 2 ? task.groups : DEFAULT_GROUPS;
    const groups = source.map((group) =>
        (Array.isArray(group) ? group : [])
            .map((value) => Number(value))
            .filter((value) => Number.isFinite(value)),
    );
    const k = groups.length;
    const alpha = Number.isFinite(Number(task.alpha)) ? Math.min(0.5, Math.max(0.001, Number(task.alpha))) : 0.05;

    const pooled: Array<{ value: number; group: number }> = [];
    groups.forEach((group, gi) => {
        group.forEach((value) => pooled.push({ value, group: gi }));
    });
    pooled.sort((a, b) => a.value - b.value);
    const n = pooled.length;
    const ranks = new Array<number>(n).fill(0);
    const tieSizes: number[] = [];
    let cursor = 0;
    while (cursor < n) {
        let last = cursor;
        while (last + 1 < n && pooled[last + 1]?.value === pooled[cursor]?.value) {
            last += 1;
        }
        const size = last - cursor + 1;
        if (size > 1) {
            tieSizes.push(size);
        }
        const average = (cursor + last + 2) / 2;
        for (let index = cursor; index <= last; index += 1) {
            ranks[index] = average;
        }
        cursor = last + 1;
    }

    const sizes = groups.map((group) => group.length);
    const rankSums = new Array<number>(k).fill(0);
    pooled.forEach((observation, index) => {
        rankSums[observation.group] = (rankSums[observation.group] ?? 0) + (ranks[index] ?? 0);
    });
    const meanRanks = sizes.map((size, gi) => (size > 0 ? (rankSums[gi] ?? 0) / size : 0));
    const tieSum = tieSizes.reduce((sum, size) => sum + size ** 3 - size, 0);
    const variance =
        n > 1 ? (n * (n + 1)) / 12 - tieSum / (12 * (n - 1)) : 1;

    const pairs: Array<{ i: number; j: number; z: number; p: number; pAdj: number }> = [];
    for (let i = 0; i < k; i += 1) {
        for (let j = i + 1; j < k; j += 1) {
            const ni = sizes[i] ?? 0;
            const nj = sizes[j] ?? 0;
            const se = Math.sqrt(Math.max(1e-12, variance * (1 / ni + 1 / nj)));
            const z = ((meanRanks[i] ?? 0) - (meanRanks[j] ?? 0)) / se;
            const p = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
            pairs.push({ i, j, z, p, pAdj: 0 });
        }
    }
    const pairCount = pairs.length;
    pairs.forEach((pair) => {
        pair.pAdj = Math.min(1, pair.p * pairCount);
    });

    const rowCount = k + pairCount;
    const cols = 6;
    const buildLabels = (pairIndex: number): string[][] => {
        const rows: string[][] = [];
        for (let gi = 0; gi < k; gi += 1) {
            rows.push([`G${gi + 1}`, String(sizes[gi] ?? 0), meanRanks[gi]?.toFixed(3) ?? "?", "?", "?", "?"]);
        }
        pairs.forEach((pair, index) => {
            const revealed = index <= pairIndex;
            rows.push([
                `${pair.i + 1}-${pair.j + 1}`,
                "",
                "",
                revealed ? pair.z.toFixed(3) : "?",
                revealed ? pair.p.toFixed(4) : "?",
                revealed ? pair.pAdj.toFixed(4) : "?",
            ]);
        });
        return rows;
    };
    const buildValues = (labels: string[][]): number[][] =>
        labels.map((row) => row.map((cell) => (cell === "?" || cell === "" ? 0 : Number(cell))));

    const meta = (phase: string, extra: Record<string, number | string | number[] | boolean[]> = {}) => ({
        phase,
        n,
        k,
        pairCount,
        alpha,
        sizes: [...sizes],
        ranks: [...ranks],
        meanRanks: meanRanks.map((value) => Number(value.toFixed(6))),
        tieSum,
        variance: Number(variance.toFixed(6)),
        z: pairs.map((pair) => Number(pair.z.toFixed(6))),
        p: pairs.map((pair) => Number(pair.p.toFixed(8))),
        pAdj: pairs.map((pair) => Number(pair.pAdj.toFixed(8))),
        significant: pairs.map((pair) => pair.pAdj < alpha),
        ...extra,
    });

    let step = 0;
    let labels = buildLabels(-1);
    yield {
        stepNumber: step,
        entities: makeTable(labels, buildValues(labels), -1, false),
        edges: [],
        description: `Read ${k} groups with ${n} pooled observations.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("setup"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, buildValues(labels), -1, false),
        edges: [],
        description: `Sorted the pooled values and assigned average ranks, with ${tieSizes.length} tied blocks.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("sorted"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTable(labels, buildValues(labels), -1, false),
        edges: [],
        description: `Assigned ranks 1 through ${n}, splitting ties evenly.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta("ranks", { tieSizes: [...tieSizes] }),
    };
    step += 1;

    for (let gi = 0; gi < k; gi += 1) {
        yield {
            stepNumber: step,
            entities: makeTable(labels, buildValues(labels), gi, false),
            edges: [],
            description: `Group ${gi + 1} has ${sizes[gi] ?? 0} observations and mean rank ${(meanRanks[gi] ?? 0).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("mean-rank", { activeGroup: gi }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeTable(labels, buildValues(labels), -1, false),
        edges: [],
        description: `Tie-corrected rank variance is ${variance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta("variance"),
    };
    step += 1;

    for (let index = 0; index < pairs.length; index += 1) {
        const pair = pairs[index] as { i: number; j: number; z: number; p: number; pAdj: number };
        const row = k + index;
        labels = buildLabels(index);
        const zOnly = labels.map((cells, r) =>
            r === row ? [cells[0] ?? "", "", "", cells[3] ?? "?", "?", "?"] : cells,
        );
        yield {
            stepNumber: step,
            entities: makeTable(zOnly, buildValues(zOnly), row, false),
            edges: [],
            description: `Pair ${pair.i + 1}-${pair.j + 1}: z = ${pair.z.toFixed(3)} from the mean-rank difference.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta("z", { activePair: index }),
        };
        step += 1;

        const pOnly = zOnly.map((cells, r) =>
            r === row ? [cells[0] ?? "", "", "", cells[3] ?? "", pair.p.toFixed(4), "?"] : cells,
        );
        yield {
            stepNumber: step,
            entities: makeTable(pOnly, buildValues(pOnly), row, false),
            edges: [],
            description: `Pair ${pair.i + 1}-${pair.j + 1}: two-sided p = ${pair.p.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta("p", { activePair: index }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeTable(labels, buildValues(labels), row, false),
            edges: [],
            description: `Pair ${pair.i + 1}-${pair.j + 1}: Bonferroni-adjusted p = ${pair.pAdj.toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: meta("p-adj", { activePair: index }),
        };
        step += 1;
    }

    labels = buildLabels(pairCount - 1);
    yield {
        stepNumber: step,
        entities: makeTable(labels, buildValues(labels), -1, true),
        edges: [],
        description: `Done: ${pairs.filter((pair) => pair.pAdj < alpha).length} of ${pairCount} pairs are significant at alpha = ${alpha}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: meta("done", { rowCount, cols }),
    };
}

/** The Dunn test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rank every observation together, ignoring which group it came from, and each group ends up with an average rank. If two groups really behave the same, their average ranks should be close, and the gap should be measured against how much ranks wobble by chance. Dunn's test turns that gap into a z score, reads it as a normal tail probability, and then pays a penalty for each pair examined so that a handful of lucky comparisons do not look significant.",
        invariants: [
            "Each group's mean rank is its rank sum divided by its size.",
            "Tied observations share one average rank, and the rank variance is reduced accordingly.",
            "Every pair of groups is compared exactly once, giving k(k-1)/2 comparisons.",
        ],
        correctness:
            "Under the null hypothesis that all groups share one distribution, the pooled ranks are exchangeable, so each group's rank sum has the same expectation and a variance that depends only on the total sample size and the tie correction. The difference of two group mean ranks, standardized by the square root of that variance times the sum of reciprocal group sizes, is asymptotically standard normal. A two-sided p-value follows, and the Bonferroni multiplier bounds the probability of any false rejection by the target level.",
        complexityRationale:
            "Sorting the pooled sample costs O(n log n), ranking and summing are linear, and the k^2 pairs each take constant work. Storing the pooled ranks and pair table uses O(n + k^2) space.",
        uses: [
            "Post-hoc comparisons after a significant Kruskal-Wallis test",
            "Comparing treatments when normality is doubtful",
            "Analyzing ordered survey responses across several groups",
        ],
        references: [
            "Dunn, Multiple Comparisons Using Rank Sums, Technometrics, 1964",
            "Hollander, Wolfe and Chicken, Nonparametric Statistical Methods, Chapter 12",
        ],
        workedExample:
            "With groups [12, 15, 18, 11, 14], [20, 22, 19, 24], and [30, 28, 35, 32, 27] the pooled ranks put the first group near 3.4 on average and the third near 9.8. The rank variance for 14 observations is about 17.5, so the first-versus-third z is roughly (3.4 - 9.8) divided by sqrt(17.5 times (1/5 + 1/5)), which is large and negative, and its adjusted p-value is tiny.",
    },
    id: "dunn-test",
    name: "Dunn's Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n + k^2)", space: "O(n + k^2)" },
    defaultInput: { groups: DEFAULT_GROUPS, alpha: 0.05 },
    visualType: "grid",
    run,
    pseudocode: [
        "read k groups of observations",
        "pool the values and sort them",
        "assign average ranks to tied values",
        "compute each group's mean rank",
        "compute the tie-corrected rank variance",
        "for each pair, z = mean-rank difference / standard error",
        "two-sided p = 2 * (1 - Phi(|z|))",
        "Bonferroni-adjust each p by the number of pairs",
        "done: flag pairs with adjusted p below alpha",
    ],
};

export default module;
