/**
 * moses-test.ts - Moses Test for Equal Scale
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Moses test asks whether one sample is more tightly clustered than
 * another. Pool both samples, rank the values, and look at the ranks owned by
 * the first sample. For every subset of h of those ranks, take the span from
 * smallest to largest and sum the spans. A small sum means the first sample's
 * ranks sit close together, which signals a smaller spread. The exact null
 * distribution assigns n of the N ranks to the first sample in every possible
 * way and recomputes the same span sum, so the p-value is a lower-tail count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(N, n) * C(n, h) * h) for exact enumeration
 *   Space: O(N) for ranks and the working subset
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid shows the pooled ranks, the current rank assignment, and the
 *     observed subset spans.
 *   - The summary row tracks the observed statistic, the current null
 *     statistic, the running count, and the p-value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function combinations(n: number, k: number): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const recurse = (start: number): void => {
        if (current.length === k) {
            out.push([...current]);
            return;
        }
        for (let i = start; i < n; i += 1) {
            current.push(i);
            recurse(i + 1);
            current.pop();
        }
    };
    recurse(0);
    return out;
}

function span(ranks: number[], subset: number[]): number {
    let min = Infinity;
    let max = -Infinity;
    for (const index of subset) {
        const rank = ranks[index] ?? 0;
        min = Math.min(min, rank);
        max = Math.max(max, rank);
    }
    return max - min;
}

function spanSum(ranks: number[], subsets: number[][]): number {
    return subsets.reduce((sum, subset) => sum + span(ranks, subset), 0);
}

interface Snapshot {
    pooled: number[];
    groups: string[];
    ranks: number[];
    mask: boolean[];
    observedSpans: number[];
    observedStatistic: number;
    nullStatistic: number;
    count: number;
    pValue: number;
    assignments: number;
    summaryReady: boolean;
}

function makeCells(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const N = snapshot.pooled.length;
    const width = Math.max(N, snapshot.observedSpans.length, 4);
    const cell = (
        row: number,
        col: number,
        label: string,
        value: number,
        state: EntityState,
        metadata: Record<string, number | string>,
    ): void => {
        entities.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, ...metadata },
        });
    };

    for (let col = 0; col < width; col += 1) {
        if (col < N) {
            const group = snapshot.groups[col] ?? "x";
            cell(
                0,
                col,
                `${(snapshot.pooled[col] ?? 0).toFixed(1)}`,
                snapshot.pooled[col] ?? 0,
                group === "x" ? "active" : "visited",
                { kind: "pooled", group },
            );
            cell(
                1,
                col,
                `r${(snapshot.ranks[col] ?? 0).toFixed(1)}`,
                snapshot.ranks[col] ?? 0,
                snapshot.mask[col] ? "comparing" : "idle",
                { kind: "mask" },
            );
        } else {
            cell(0, col, "-", 0, "idle", { kind: "pooled" });
            cell(1, col, "-", 0, "idle", { kind: "mask" });
        }
        if (col < snapshot.observedSpans.length) {
            cell(
                2,
                col,
                `s=${(snapshot.observedSpans[col] ?? 0).toFixed(1)}`,
                snapshot.observedSpans[col] ?? 0,
                "highlight",
                { kind: "span", index: col },
            );
        } else {
            cell(2, col, "-", 0, "idle", { kind: "span" });
        }
    }

    const summary = [
        {
            label: `S=${snapshot.observedStatistic.toFixed(1)}`,
            value: snapshot.observedStatistic,
            state: "sorted" as EntityState,
        },
        {
            label: `S*=${snapshot.nullStatistic.toFixed(1)}`,
            value: snapshot.nullStatistic,
            state: "comparing" as EntityState,
        },
        {
            label: `count=${snapshot.count}`,
            value: snapshot.count,
            state: "highlight" as EntityState,
        },
        {
            label: `p=${snapshot.pValue.toFixed(4)}`,
            value: snapshot.pValue,
            state: snapshot.summaryReady ? ("sorted" as EntityState) : ("idle" as EntityState),
        },
    ];
    summary.forEach((entry, col) =>
        cell(3, col, entry.label, entry.value, entry.state, { kind: "summary", index: col }),
    );
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[]; y?: number[] } | null) ?? {};
    // shortcut: exact enumeration is exponential in N, so cap each sample at 6 (N <= 12)
    const x =
        Array.isArray(task.x) && task.x.length > 1
            ? task.x.map(Number).slice(0, 6)
            : [1.2, 1.5, 2, 2.2, 2.6];
    const y =
        Array.isArray(task.y) && task.y.length > 1
            ? task.y.map(Number).slice(0, 6)
            : [0.5, 3, 4.2, 5.5, 6.1];
    const n = x.length;
    const m = y.length;
    const N = n + m;

    const pooledItems = [
        ...x.map((value) => ({ value, group: "x" })),
        ...y.map((value) => ({ value, group: "y" })),
    ].sort((a, b) => a.value - b.value);
    const pooled = pooledItems.map((item) => item.value);
    const groups = pooledItems.map((item) => item.group);
    const ranks = new Array<number>(N).fill(0);
    let index = 0;
    while (index < N) {
        let end = index + 1;
        while (end < N && (pooled[end] ?? 0) === (pooled[index] ?? 0)) end += 1;
        const average = (index + 1 + end) / 2;
        for (let t = index; t < end; t += 1) ranks[t] = average;
        index = end;
    }
    const ranksX = groups
        .map((group, position) => ({ group, rank: ranks[position] ?? 0 }))
        .filter((item) => item.group === "x")
        .map((item) => item.rank);

    const h = Math.min(n, Math.max(2, n - 2));
    const observedSubsets = combinations(n, h);
    const observedSpans = observedSubsets.map((subset) => span(ranksX, subset));
    const observedStatistic = observedSpans.reduce((sum, value) => sum + value, 0);

    const assignments = combinations(N, n);
    const nullStatistics = assignments.map((choice) => {
        const assigned = choice.map((position) => ranks[position] ?? 0);
        return spanSum(assigned, combinations(n, h));
    });
    const countTotal = nullStatistics.filter((value) => value <= observedStatistic + 1e-12).length;
    const pValue = countTotal / Math.max(1, nullStatistics.length);

    let step = 0;
    let runningSpan = 0;
    let mask: boolean[] = new Array<boolean>(N).fill(false);
    let nullStatistic = 0;
    let count = 0;
    let summaryReady = false;

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        n,
        m,
        N,
        h,
        ranks,
        ranksX,
        observedStatistic,
        nullStatistic,
        count,
        assignments: assignments.length,
        pValue,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: makeCells({
            pooled,
            groups,
            ranks,
            mask,
            observedSpans,
            observedStatistic,
            nullStatistic,
            count,
            pValue,
            assignments: assignments.length,
            summaryReady,
        }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: meta(),
    });

    yield frame(`Pool ${n} and ${m} observations for ${N} values and prepare ranks.`, 0);
    step += 1;

    yield frame(
        `Ranks run from 1 to ${N}; the first sample owns ranks [${ranksX.map((r) => r.toFixed(1)).join(", ")}].`,
        1,
    );
    step += 1;

    for (let subset = 0; subset < observedSubsets.length; subset += 1) {
        runningSpan += observedSpans[subset] ?? 0;
        yield frame(
            `Subset ${subset} has span ${(observedSpans[subset] ?? 0).toFixed(1)}; running sum ${runningSpan.toFixed(1)}.`,
            2,
        );
        step += 1;
    }

    yield frame(
        `Observed span sum is ${observedStatistic.toFixed(1)} over ${observedSubsets.length} subsets.`,
        3,
    );
    step += 1;

    yield frame(`Enumerate all ${assignments.length} ways to give the first sample ${n} ranks.`, 4);
    step += 1;

    for (let assignment = 0; assignment < assignments.length; assignment += 1) {
        const choice = assignments[assignment] as number[];
        mask = new Array<boolean>(N).fill(false);
        for (const position of choice) mask[position] = true;
        nullStatistic = nullStatistics[assignment] ?? 0;
        if (nullStatistic <= observedStatistic + 1e-12) count += 1;
        yield frame(
            `Assignment ${assignment + 1}: span sum ${nullStatistic.toFixed(1)}; ${count} at most observed.`,
            5,
        );
        step += 1;
    }

    summaryReady = true;
    yield frame(
        `${count} of ${assignments.length} assignments are at most the observed statistic.`,
        6,
    );
    step += 1;

    yield frame(`Exact lower-tail p-value is ${pValue.toFixed(4)}.`, 7);
    step += 1;

    yield frame(
        `Done: Moses span sum ${observedStatistic.toFixed(1)} with p = ${pValue.toFixed(4)}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Scale is about spread, not center. Rank all observations together and watch which ranks the first sample gets. If that sample is tight, its ranks form a compact block, so any subset of them has a small span. Summing spans over all size-h subsets turns that observation into one number, and comparing it with every possible rank assignment gives an exact test.",
        invariants: [
            "The pooled ranks are a permutation of the average ranks, so the null assigns each rank exactly once.",
            "The span of a subset is the largest rank minus the smallest.",
            "The observed assignment is one of the enumerated null assignments.",
        ],
        correctness:
            "Under the null the first sample's n ranks are equally likely to be any n of the N ranks, so each combination is one equally likely outcome. The statistic is a function of those ranks only, and counting outcomes with a span sum at most the observed value gives the exact lower-tail probability. A tightly clustered sample has an unusually small span sum, which is why the test rejects on the lower tail.",
        complexityRationale:
            "There are C(N,n) rank assignments and each evaluates C(n,h) subsets of h ranks, so exact enumeration costs O(C(N,n) C(n,h) h) time. Ranking and the working subset need O(N) space.",
        uses: [
            "Testing equal dispersion without a normality assumption",
            "Comparing measurement variability between two groups",
            "A rank-based alternative when outliers inflate the variance",
        ],
        references: [
            "Moses, Rank Tests of Dispersion, Annals of Mathematical Statistics 1963",
            "Hollander, Wolfe and Chicken, Nonparametric Statistical Methods",
        ],
        workedExample:
            "With the tight sample ranked 2 through 6 among ten values and h = 3, each of the ten subsets spans at most four ranks, so the sum is small. Random rank assignments usually scatter more widely, giving a small lower-tail p-value.",
    },
    id: "moses-test",
    name: "Moses Test",
    category: "statistics-probability",
    complexity: { time: "O(C(N,n) * C(n,h) * h)", space: "O(N)" },
    defaultInput: {
        x: [1.2, 1.5, 2, 2.2, 2.6],
        y: [0.5, 3, 4.2, 5.5, 6.1],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two samples and pool them",
        "rank the pooled values, averaging ties",
        "choose h and enumerate size-h subsets of the first sample",
        "sum the spans of those subsets into the observed statistic",
        "enumerate every way to assign n ranks to the first sample",
        "recompute the span sum for each assignment",
        "count assignments with a statistic at most the observed",
        "divide the count by the number of assignments",
        "done: report the observed statistic and exact p-value",
    ],
};

export default module;
