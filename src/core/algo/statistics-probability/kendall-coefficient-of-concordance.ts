/**
 * kendall-coefficient-of-concordance.ts - Kendall's Coefficient of Concordance W
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kendall's W measures agreement among m raters who rank the same n objects.
 * Each rater turns its ratings into ranks 1..n, tied objects receive their
 * average rank, and the ranks for each object are summed across raters. If the
 * raters agree, the rank sums spread far from their mean and the sum of
 * squared deviations S is large; if they are indifferent, the rank sums cluster
 * near the mean. W = 12 S / (m^2 (n^3 - n) - m T) normalizes S into [0, 1],
 * where T corrects for ties. W is also the average Spearman correlation among
 * the raters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n log n) for m raters and n objects
 *   Space: O(m * n) for the rank table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Rows are raters and columns are objects; the last row holds rank sums.
 *   - A row shows raw ratings until ranked, then its assigned ranks.
 *   - meta records the rank sums, S, the tie correction, and W.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface KwInput {
    ratings?: number[][];
}

const DEFAULT_RATINGS = [
    [3, 1, 4, 5, 2],
    [2, 1, 5, 4, 3],
    [3, 2, 4, 5, 1],
    [2, 1, 4, 5, 3],
];

/** Average ranks for one rater, ties sharing the mean of their positions. */
function rankRow(row: number[]): number[] {
    const order = row.map((value, index) => ({ value, index })).sort((a, b) => (a.value !== b.value ? a.value - b.value : a.index - b.index));
    const ranks = new Array<number>(row.length).fill(0);
    let i = 0;
    while (i < order.length) {
        let j = i;
        while (j + 1 < order.length && (order[j + 1]?.value ?? 0) === (order[i]?.value ?? 0)) {
            j += 1;
        }
        const average = (i + j) / 2 + 1;
        for (let t = i; t <= j; t += 1) {
            ranks[order[t]?.index ?? 0] = average;
        }
        i = j + 1;
    }
    return ranks;
}

/** Tie correction sum (t^3 - t) for one rater's ranks. */
function tieTerm(ranks: number[]): number {
    const counts = new Map<number, number>();
    for (const rank of ranks) {
        counts.set(rank, (counts.get(rank) ?? 0) + 1);
    }
    let total = 0;
    for (const count of counts.values()) {
        total += count ** 3 - count;
    }
    return total;
}

/** Grid of ratings, assigned ranks, and rank sums. */
function makeGrid(
    ratings: number[][],
    ranks: number[][],
    processed: number,
    rankSums: number[],
    activeRow: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const m = ratings.length;
    const n = ratings[0]?.length ?? 0;
    for (let r = 0; r < m; r += 1) {
        for (let c = 0; c < n; c += 1) {
            const ranked = r < processed;
            const value = ranked ? (ranks[r]?.[c] ?? 0) : (ratings[r]?.[c] ?? 0);
            let state: EntityState = ranked ? "visited" : "idle";
            if (!done && r === activeRow) {
                state = "highlight";
            }
            if (done) {
                state = "sorted";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: Number.isInteger(value) ? String(value) : value.toFixed(1),
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, ranked },
            });
        }
    }
    for (let c = 0; c < n; c += 1) {
        entities.push({
            id: `sum-${c}`,
            type: "cell" as const,
            label: `R=${rankSums[c] ?? 0}`,
            value: rankSums[c] ?? 0,
            state: done ? "sorted" : "comparing",
            x: c,
            y: m,
            width: 0,
            height: 0,
            metadata: { row: m, col: c, role: "rank-sum" },
        });
    }
    return entities;
}

/** The Kendall W generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KwInput | null) ?? {};
    const ratings = Array.isArray(task.ratings) && task.ratings.length > 0 ? task.ratings : DEFAULT_RATINGS;
    const m = ratings.length;
    const n = ratings.reduce((min, row) => Math.min(min, row.length), Number.POSITIVE_INFINITY);
    const width = Number.isFinite(n) ? n : 0;
    const table = ratings.map((row) => row.slice(0, width).map((value) => Number(value) || 0));

    const ranks: number[][] = table.map(() => []);
    const rankSums = new Array<number>(width).fill(0);
    let processed = 0;
    let tieCorrection = 0;
    let step = 0;

    const meanRank = (m * (width + 1)) / 2;
    const S = (): number => rankSums.reduce((acc, R) => acc + (R - meanRank) * (R - meanRank), 0);
    const denominator = (): number => m * m * (width ** 3 - width) - m * tieCorrection;
    const W = (): number => {
        const denom = denominator();
        return denom > 0 ? (12 * S()) / denom : 0;
    };

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        done: boolean,
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeGrid(table, ranks, processed, rankSums, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                raters: m,
                objects: width,
                meanRank,
                rankSums: rankSums.slice(),
                S: S(),
                tieCorrection,
                W: W(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `${m} raters ranking ${width} objects.`, -1, false);

    for (let r = 0; r < m; r += 1) {
        ranks[r] = rankRow(table[r] ?? []);
        processed = r + 1;
        yield emit(1, `Rater ${r + 1} ranks: ${(ranks[r] ?? []).join(", ")}.`, r, false, { currentRater: r });
        for (let c = 0; c < width; c += 1) {
            rankSums[c] = (rankSums[c] ?? 0) + (ranks[r]?.[c] ?? 0);
        }
        tieCorrection += tieTerm(ranks[r] ?? []);
        yield emit(2, `Added rater ${r + 1} to the rank sums: ${rankSums.join(", ")}.`, r, false, { currentRater: r });
    }

    yield emit(3, `Mean rank ${meanRank.toFixed(2)}, S = sum (R - meanRank)^2 = ${S()}.`, -1, false);
    yield emit(4, `Tie correction T = ${tieCorrection}.`, -1, false);
    yield emit(5, `W = 12 * ${S()} / (${m}^2 * (${width}^3 - ${width}) - ${m} * ${tieCorrection}) = ${W().toFixed(6)}.`, -1, false);
    yield emit(6, `Done: Kendall's W = ${W().toFixed(6)}.`, -1, true);
}

/** The Kendall W module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When several judges rank the same items, we want a single number for how much they agree. Summing each item's ranks across judges turns agreement into spread: if everyone likes the same items, the sums are far apart; if judges disagree, they cancel out. Kendall's W rescales that spread so 0 means no agreement and 1 means identical rankings, which also makes it the average pairwise Spearman correlation.",
        invariants: [
            "The rank sums total m * n * (n + 1) / 2, so their mean is always m(n + 1)/2.",
            "The tie correction only reduces the denominator, and it vanishes when there are no ties.",
            "W lies in [0, 1] and equals 1 exactly when every rater gives the same ranking.",
        ],
        correctness:
            "For a random permutation the expected squared deviation sum is m^2 (n^3 - n) / 12, which is the no-tie denominator divided by 12. Thus W is S divided by its maximum, the ratio of observed to maximal spread, and it is a monotone rescaling of the Friedman statistic. Average ties shrink the attainable spread by exactly T per rater, which is why the denominator subtracts m T. Identical rankings maximize S and give W = 1.",
        complexityRationale:
            "Ranking one rater sorts n values, so O(n log n) per rater and O(m n log n) overall. The rank table and sums take O(m n) space.",
        uses: [
            "Agreement among judges in contests and taste tests",
            "Consensus ranking in multi-criteria decision making",
            "Testing whether raters are consistent before averaging their scores",
        ],
        references: [
            "Kendall and Babington Smith, The Problem of m Rankings, Annals of Mathematical Statistics, 1939",
            "Siegel and Castellan, Nonparametric Statistics for the Behavioral Sciences, 1988",
        ],
        workedExample:
            "Four raters rank five objects and the rank sums are 10, 5, 17, 19, 9 with mean 12. Then S = 136 and, with no ties, W = 12 * 136 / 1920 = 0.85, strong agreement.",
    },
    id: "kendall-coefficient-of-concordance",
    name: "Kendall Coefficient of Concordance",
    category: "statistics-probability",
    complexity: { time: "O(m n log n)", space: "O(m n)" },
    defaultInput: { ratings: DEFAULT_RATINGS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize m raters, n objects, and rank sums R_j = 0",
        "for each rater, rank the n objects from 1 to n",
        "assign tied objects their average rank and add each rank to R_j",
        "compute the mean rank and S = sum (R_j - meanRank)^2",
        "compute the tie correction T = sum (t^3 - t) over tie groups",
        "W = 12 S / (m^2 (n^3 - n) - m T)",
        "done: report W, S, and the rank sums",
    ],
};

export default module;
