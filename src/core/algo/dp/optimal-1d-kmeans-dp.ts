/**
 * optimal-1d-kmeans-dp.ts - Optimal 1D K-Means (DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sorted one-dimensional points are split into k contiguous clusters so the
 * total squared distance to each cluster mean is minimal. With prefix sums the
 * cost of clustering [a..b] is available in constant time, and
 *
 *   dp[c][i] = min over j < i of dp[c-1][j] + cost(j, i-1)
 *
 * is the best cost for the first i points using c clusters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n^2)
 *   Space: O(k * n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are cluster counts, columns are prefix lengths.
 *   - The cell being filled is YELLOW (comparing); the previous-row candidate
 *     is PINK (highlight); completed cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - dp[c][i] is infinite when i < c, since every cluster needs a point.
 *   - dp is non-increasing in c for fixed i.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { points: [1, 2, 3, 10, 11, 12], k: 2 };

/**
 * Build cells for the dp table.
 *
 * @param table Row-major values.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const r = table[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(Number(value.toFixed(2))) : "inf",
                value: Number.isFinite(value) ? value : 0,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { clusters: row, prefix: col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[]; k?: number } | null) ?? {};
    const raw =
        Array.isArray(task.points) && task.points.length > 0 ? task.points : DEFAULT_INPUT.points;
    const points = raw
        .slice(0, 20)
        .map((v) => Number(v) || 0)
        .sort((a, b) => a - b);
    const n = points.length;
    const wanted = Number.isInteger(task.k) ? (task.k as number) : DEFAULT_INPUT.k;
    const k = Math.max(1, Math.min(wanted, n));

    const prefix = new Array<number>(n + 1).fill(0);
    const prefixSq = new Array<number>(n + 1).fill(0);
    for (let i = 0; i < n; i += 1) {
        const x = points[i] ?? 0;
        prefix[i + 1] = (prefix[i] ?? 0) + x;
        prefixSq[i + 1] = (prefixSq[i] ?? 0) + x * x;
    }
    const cost = (a: number, b: number): number => {
        const count = b - a + 1;
        if (count <= 0) return 0;
        const sum = (prefix[b + 1] ?? 0) - (prefix[a] ?? 0);
        const sq = (prefixSq[b + 1] ?? 0) - (prefixSq[a] ?? 0);
        return sq - (sum * sum) / count;
    };

    const dp: number[][] = Array.from({ length: k + 1 }, () =>
        new Array<number>(n + 1).fill(Infinity),
    );
    dp[0]![0] = 0;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map(),
        `Sort the ${n} points and build prefix sums and squared prefix sums.`,
        { n, k },
    );
    yield frame(
        1,
        new Map(),
        "With prefix sums, the cost of any cluster is one subtraction away.",
        { n },
    );
    yield frame(
        2,
        new Map<string, EntityState>([["0,0", "sorted"]]),
        "dp[0][0] = 0; every other cell starts at infinity.",
        {
            n,
            k,
        },
    );

    for (let c = 1; c <= k; c += 1) {
        yield frame(3, new Map(), `Place cluster ${c}.`, { c });
        for (let i = c; i <= n; i += 1) {
            yield frame(
                4,
                new Map<string, EntityState>([[`${c},${i}`, "active"]]),
                `Cluster the first ${i} points into ${c} groups.`,
                { c, i },
            );
            let best = Infinity;
            let bestJ = -1;
            for (let j = c - 1; j < i; j += 1) {
                const previous = dp[c - 1]?.[j] ?? Infinity;
                const local = cost(j, i - 1);
                const candidate = previous + local;
                yield frame(
                    5,
                    new Map<string, EntityState>([
                        [`${c},${i}`, "comparing"],
                        [`${c - 1},${j}`, "highlight"],
                    ]),
                    `Split after ${j}: ${Number.isFinite(previous) ? previous.toFixed(2) : "inf"} + ${local.toFixed(2)} = ${candidate.toFixed(2)}.`,
                    { c, i, j, candidate: Number(candidate.toFixed(2)) },
                );
                if (candidate < best) {
                    best = candidate;
                    bestJ = j;
                    yield frame(
                        6,
                        new Map<string, EntityState>([[`${c},${i}`, "sorted"]]),
                        `New best for dp[${c}][${i}]: ${best.toFixed(2)} with split after ${bestJ}.`,
                        { c, i, best: Number(best.toFixed(2)), split: bestJ },
                    );
                }
            }
            dp[c]![i] = best;
        }
    }

    yield frame(
        7,
        new Map<string, EntityState>([[`${k},${n}`, "sorted"]]),
        `Minimum total squared error with ${k} clusters is ${(dp[k]?.[n] ?? 0).toFixed(2)}.`,
        { answer: dp[k]?.[n] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "optimal-1d-kmeans-dp",
    name: "Optimal 1D K-Means (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(k * n^2)", space: "O(k * n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "sort the points and build prefix sums",
        "precompute cost(a, b) for any cluster from the prefix sums",
        "set up dp[0][0] <- 0 and every other dp[c][i] <- infinity",
        "for cluster c from 1 to k",
        "for prefix i from c to n",
        "for split j from c-1 to i-1: candidate <- dp[c-1][j] + cost(j, i-1)",
        "keep the split j that attains the minimum in dp[c][i]",
        "done: dp[k][n] is the minimum total squared error",
    ],
    education: {
        intuition:
            "Clusters of sorted points are contiguous, so the problem is where to place k-1 cut points. Fixing the last cut leaves a smaller instance with one fewer cluster, which is exactly the subproblem the table stores. The cost of a candidate last cluster is the sum of squared distances to its mean, computed in constant time from prefix sums.",
        invariants: [
            "dp[c][i] is the minimum cost of splitting the first i sorted points into c nonempty clusters.",
            "dp[c][i] is infinity whenever i < c.",
            "Every transition reads dp[c-1][j] with j < i, so clusters never overlap.",
        ],
        correctness:
            "Any optimal split of the first i points into c clusters has a last cut after some j, leaving an optimal split of the first j points into c-1 clusters plus the cost of [j..i-1]. If the prefix were not optimal we could swap in a better one, so taking the minimum over all j finds the optimum. Induction on c and i covers every partition, and dp[k][n] is the answer.",
        complexityRationale:
            "There are k * n table entries and each tries O(n) splits, so time is O(k * n^2). The table uses O(k * n) space, and the cost function is O(1) thanks to prefix sums.",
        uses: [
            "Segmenting sorted measurements into homogeneous runs",
            "Quantizing a one-dimensional signal with a fixed number of levels",
            "Choosing breakpoints for piecewise-constant approximations",
        ],
        references: [
            "Bellman, Dynamic Programming, segmentation of ordered data",
            "Kleinberg and Tardos, Algorithm Design, dynamic programming chapter (segmentation)",
        ],
        workedExample:
            "For points 1, 2, 3, 10, 11, 12 with k = 2, the best cut is after 3: each cluster has squared error 2, so the total is 4.",
    },
};

export default module;
