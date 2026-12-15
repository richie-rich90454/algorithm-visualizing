/**
 * divide-and-conquer-dp-optimization.ts - Divide and Conquer DP Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Speeds up layered DPs of the form
 *
 *   dp[g][i] = min over 0 <= j < i of (dp[g-1][j] + cost(j, i))
 *
 * when the optimal split point is monotone in i: once the best j for i is
 * known, every smaller i can only use j at or below it, and every larger i can
 * only use j at or above it. The classic proof uses the quadrangle inequality
 * (also called the Monge condition) on the cost.
 *
 * The example problem partitions an array into K contiguous groups while
 * minimizing the sum of squared group sums, with cost(j, i) = (P[i] - P[j])^2
 * for prefix sums P. That cost is Monge, so the split points are monotone.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K n log n) - each row is a recursion whose candidate ranges
 *          partition into O(n) work per level
 *   Space: O(K n) for the full table, O(n) with two rolling rows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell dp[g][mid] being solved is YELLOW (comparing).
 *   - The source cell dp[g-1][j] under test is BLUE (active).
 *   - A finalized cell is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The monotonicity of the optimal split is the entire optimization.
 *   - Cells are finalized out of order, but only after their opt window is set.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) continue;
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? String(value) : "\u221e",
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; groups?: number } | null) ?? {};
    const arr = task.array ?? [3, 1, 4, 1, 5, 9, 2];
    const n = arr.length;
    const requested = task.groups ?? 3;
    const K = Math.max(1, Math.min(requested, Math.max(1, n)));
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

    const dp: number[][] = Array.from({ length: K + 1 }, () =>
        new Array<number>(n + 1).fill(INF),
    );
    dp[0]![0] = 0;

    if (n === 0) {
        yield frame(0, new Map([["0,0", "sorted"]]), "Empty array: the minimum partition cost is 0.", {
            answer: 0,
        });
        return;
    }

    const prefix = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i += 1) {
        prefix[i] = (prefix[i - 1] ?? 0) + (arr[i - 1] ?? 0);
    }

    yield frame(
        0,
        new Map([["0,0", "sorted"]]),
        `Prefix sums ready for [${arr.join(", ")}]; dp[0][0] = 0 seeds the table.`,
        { groups: K },
    );

    for (let g = 1; g <= K; g += 1) {
        yield frame(
            1,
            new Map([[`${g - 1},0`, "active"]]),
            `Fill row g = ${g} from the finished row ${g - 1}.`,
            { g },
        );

        const solve = function* (
            l: number,
            r: number,
            optL: number,
            optR: number,
        ): Generator<VisualFrame, void, unknown> {
            if (l > r) return;
            const mid = Math.floor((l + r) / 2);

            yield frame(
                2,
                new Map([[`${g},${mid}`, "active"]]),
                `Solve dp[${g}][${mid}] on the range [${l}, ${r}].`,
                { g, mid, l, r },
            );

            const lo = Math.max(optL, g - 1);
            const hi = Math.min(optR, mid - 1);

            yield frame(
                3,
                new Map([
                    [`${g},${mid}`, "active"],
                    [`${g - 1},${lo}`, "highlight"],
                    [`${g - 1},${hi}`, "highlight"],
                ]),
                `Monotone split: only j in [${lo}, ${hi}] can be optimal for i = ${mid}.`,
                { g, mid, lo, hi },
            );

            let best = INF;
            let bestJ = lo;
            for (let j = lo; j <= hi; j += 1) {
                const prev = dp[g - 1]?.[j] ?? INF;
                if (!Number.isFinite(prev)) continue;
                const segment = (prefix[mid] ?? 0) - (prefix[j] ?? 0);
                const candidate = prev + segment * segment;
                const states = new Map<string, EntityState>([
                    [`${g},${mid}`, "comparing"],
                    [`${g - 1},${j}`, "active"],
                ]);
                if (candidate < best) {
                    best = candidate;
                    bestJ = j;
                    yield frame(
                        4,
                        states,
                        `j = ${j}: group sum ${segment}, cost ${candidate} becomes the best so far.`,
                        { g, mid, j, candidate },
                    );
                } else {
                    yield frame(
                        4,
                        states,
                        `j = ${j}: group sum ${segment}, cost ${candidate} does not beat ${best}.`,
                        { g, mid, j, candidate },
                    );
                }
            }

            dp[g]![mid] = best;
            yield frame(
                5,
                new Map([[`${g},${mid}`, "sorted"]]),
                `dp[${g}][${mid}] = ${best}, achieved with the split at j = ${bestJ}.`,
                { g, mid, best, bestJ },
            );

            if (l <= mid - 1) {
                yield frame(
                    6,
                    new Map([[`${g},${mid}`, "sorted"]]),
                    `Recurse left on [${l}, ${mid - 1}] with optR = ${bestJ}.`,
                    { g, l, r: mid - 1, optL, optR: bestJ },
                );
                yield* solve(l, mid - 1, optL, bestJ);
            }
            if (mid + 1 <= r) {
                yield frame(
                    6,
                    new Map([[`${g},${mid}`, "sorted"]]),
                    `Recurse right on [${mid + 1}, ${r}] with optL = ${bestJ}.`,
                    { g, l: mid + 1, r, optL: bestJ, optR },
                );
                yield* solve(mid + 1, r, bestJ, optR);
            }
        };

        yield* solve(g, n, g - 1, n);
    }

    yield frame(
        7,
        new Map([[`${K},${n}`, "sorted"]]),
        `Done: the minimum cost to split into ${K} group(s) is ${dp[K]?.[n]}.`,
        { answer: dp[K]?.[n] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "divide-and-conquer-dp-optimization",
    name: "Divide and Conquer DP Optimization",
    category: "dynamic-programming",
    complexity: { time: "O(K n log n)", space: "O(K n)" },
    defaultInput: { array: [3, 1, 4, 1, 5, 9, 2], groups: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up prefix sums P and dp[0][0] <- 0, all other dp[0][i] <- infinity",
        "for g <- 1 to K: fill row g from the finished row g-1",
        "solve(l, r, optL, optR): mid <- floor((l + r) / 2)",
        "search j only in [max(optL, g-1), min(optR, mid-1)] by monotonicity",
        "candidate <- dp[g-1][j] + (P[mid] - P[j])^2",
        "keep the smallest candidate as dp[g][mid] and remember its split bestJ",
        "recurse left with optR <- bestJ and right with optL <- bestJ",
        "done: dp[K][n] is the minimum partition cost",
    ],
    education: {
        intuition:
            "Layered DPs try every split j for every target i, which is quadratic per layer. When the cost satisfies the quadrangle inequality, the best split moves monotonically with i: it never jumps backwards. Divide and conquer exploits this by solving the middle i first, then restricting the left half to splits at or below the winner and the right half to splits at or above it. Each level of the recursion still touches only O(n) candidate pairs in total.",
        invariants: [
            "For every call, the true optimal split of each i in [l, r] lies in [optL, optR].",
            "Splits are monotone: opt(i) <= opt(i+1) for all i.",
            "dp[g-1][j] is final before row g reads it.",
        ],
        correctness:
            "The quadrangle inequality on the cost implies the monotonicity of optimal split points. Assume the window [optL, optR] contains the optimum for every i in [l, r]. Solving mid finds its true optimum bestJ inside the window. For i < mid the optimum is at most bestJ, and for i > mid it is at least bestJ, so the two recursive windows remain valid. Induction on the recursion depth proves every cell is exact.",
        complexityRationale:
            "The recursion is T(m) = 2T(m/2) + O(m + window), and the windows at each depth are disjoint, so one layer costs O(n log n). With K layers the total is O(K n log n). The table stores (K+1)(n+1) entries, which can be reduced to two rows.",
        uses: [
            "Optimal partitioning of arrays or sequences",
            "Layered resource allocation and scheduling DPs",
            "Speeding up quadratic transition DPs with Monge costs",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, dynamic programming",
            "Galil and Park, 'Dynamic programming with convexity, concavity and sparsity', 1992",
        ],
        workedExample:
            "For the array [3, 1, 4, 1, 5, 9, 2] with K = 3 groups the optimum is 221, from the groups [3, 1, 4], [1, 5], and [9, 2]: their sums are 8, 6, and 11, and 64 + 36 + 121 = 221. A poor split such as [3], [1, 4, 1, 5, 9], [2] costs 9 + 400 + 4 = 413. The monotone split search reaches the optimum while testing far fewer than the 15 possible cut pairs.",
    },
};

export default module;
