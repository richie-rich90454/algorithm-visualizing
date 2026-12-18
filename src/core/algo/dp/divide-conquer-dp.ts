/**
 * divide-conquer-dp.ts – Divide-and-Conquer DP optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Divide-and-conquer DP optimizes DP recurrences of the form
 *
 *   dp[i][j] = min over k < j of (dp[i-1][k] + cost(k, j))
 *
 * when the optimal split index opt[i][j] is monotonic: opt[i][j-1] ≤ opt[i][j].
 * Instead of scanning every k, each row is solved with a divide-and-conquer
 * that only searches the feasible split range, cutting O(n²) per row to
 * O(n log n) per row.
 *
 * The example problem is the classic "divide the array into m contiguous
 * parts minimizing total cost" (here cost = sum of squared distances to the
 * part mean, using a simple proxy).
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m·n log n) vs O(m·n²) naive
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The subproblem cell being solved is YELLOW (comparing).
 *   - The feasible split range is PINK (highlight).
 *   - The chosen split is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The monotonicity (quadrangle inequality) assumption is essential.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === Infinity ? "∞" : String(value),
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

/** A simple cost proxy: cost(a, b) = Σ |a[i] - b| minimized at b = mean. */
function costSum(arr: number[], l: number, r: number): number {
    const slice = arr.slice(l, r + 1);
    if (slice.length === 0) {
        return 0;
    }
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    return slice.reduce((sum, v) => sum + (v - mean) * (v - mean), 0);
}

/**
 * The Divide-and-Conquer DP generator.
 *
 * @param input `{ array, groups }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; groups?: number } | null) ?? {};
    const arr = (
        Array.isArray(task.array) ? task.array.map((v) => Number(v) || 0) : [1, 2, 6, 8, 10, 20]
    ).slice(0, 40);
    const requested =
        typeof task.groups === "number" && Number.isFinite(task.groups)
            ? Math.floor(task.groups)
            : 3;

    const n = arr.length;
    const m = Math.max(1, Math.min(requested, n || 1, 20));
    let step = 0;

    // Edge case: nothing to split, or no groups to split into.
    if (n === 0 || m < 1) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Need a non-empty array and at least one group.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { rows: 0, cols: 0, minCost: n === 0 ? 0 : Infinity },
        };
        return;
    }

    // dp[g][i] = min cost to split arr[0..i] into g groups.
    const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n).fill(Infinity));

    // Base: one group is just the cost of the whole prefix.
    for (let i = 0; i < n; i += 1) {
        dp[1][i] = costSum(arr, 0, i);
    }

    // Frame 0: the initialized table.
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Split [${arr.join(", ")}] into ${m} groups, minimizing cost.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: m + 1, cols: n },
    };
    step += 1;

    // Divide-and-conquer DP over groups.
    for (let g = 2; g <= m; g += 1) {
        const solve = function* (
            l: number,
            r: number,
            optL: number,
            optR: number,
        ): Generator<VisualFrame, void, unknown> {
            if (l > r) {
                return;
            }
            const mid = Math.floor((l + r) / 2);

            // Search k in [optL, min(optR, mid - 1)] so the last group is non-empty.
            let best = Infinity;
            let bestK = optL;
            for (let k = optL; k <= Math.min(optR, mid - 1); k += 1) {
                const prev = dp[g - 1]?.[k] ?? Infinity;
                const cost = costSum(arr, k + 1, mid);
                const total = prev + cost;
                if (total < best) {
                    best = total;
                    bestK = k;
                }

                const states = new Map<string, EntityState>([
                    [`${g},${mid}`, "comparing"],
                    [`${g - 1},${k}`, "highlight"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, states),
                    edges: [],
                    description: `Group ${g}, element ${mid}: trying split k=${k} → ${total}.`,
                    codeLineNumber: 1,
                    layout: "grid",
                    meta: { rows: m + 1, cols: n },
                };
                step += 1;
            }
            dp[g][mid] = best;

            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${g},${mid}`, "sorted"]])),
                edges: [],
                description: `dp[${g}][${mid}] = ${best} (best k=${bestK}).`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows: m + 1, cols: n },
            };
            step += 1;

            // Recurse on both halves with the restricted split ranges.
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${g},${mid}`, "sorted"]])),
                edges: [],
                description: `Recurse: left [${l}, ${mid - 1}] with k <= ${bestK}; right [${mid + 1}, ${r}] with k >= ${bestK}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows: m + 1, cols: n },
            };
            step += 1;
            yield* solve(l, mid - 1, optL, bestK);
            yield* solve(mid + 1, r, bestK, optR);
        };

        yield* solve(0, n - 1, 0, n - 1);
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Minimum total cost with ${m} groups = ${dp[m]?.[n - 1]}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: m + 1, cols: n, minCost: dp[m]?.[n - 1] },
    };
}

/** The Divide-and-Conquer DP module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Divide and conquer DP speeds up recurrences whose optimal split index is monotone in the interval endpoint. Instead of scanning every possible split for each cell, a recursive solve limits the search to a bounded k range and passes narrowed ranges to its children. This cuts O(n^2) work per row to O(n log n).",
        invariants: [
            "The optimal split for a midpoint lies within the current search window.",
            "opt[g][j-1] <= opt[g][j] monotonicity keeps windows valid.",
            "Left and right recursive calls use disjoint index ranges.",
        ],
        correctness:
            "The monotonicity property guarantees the optimum for a midpoint is bracketed by the optima of neighboring endpoints, so searching only that window cannot miss it. Solving the midpoint then restricts children appropriately. By induction every cell receives a search window containing its true optimum, so all values are correct.",
        complexityRationale:
            "At each recursion level the windows across all midpoints are disjoint in total size O(n log n) per row, giving O(m*n log n) time versus O(m*n^2). Two rows of dp values use O(n) space.",
        uses: [
            "Partitioning arrays into groups with monotone costs",
            "Optimal layout and segmentation problems",
            "Knuth-style DP speedups when quadrangle inequalities fail",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.5",
            "KACTL handbook, Divide and Conquer DP chapter",
        ],
        workedExample:
            "Partition [1,2,6,8,10,20] into three groups. For each group count the DP restricts the split search using the previous row's optimal indices, evaluating far fewer split candidates than a full quadratic scan.",
    },
    id: "divide-conquer-dp",
    name: "Divide & Conquer DP",
    category: "dynamic-programming",
    complexity: { time: "O(m·n log n)", space: "O(n)" },
    // A small array where the monotonic-split assumption holds.
    defaultInput: { array: [1, 2, 6, 8, 10, 20], groups: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up cost table with dp[0][i] base partition costs",
        "dp[g][i] holds min cost splitting prefix i into g groups; dp[g][i] <- min over k < i of dp[g-1][k] + C[k+1][i]",
        "compute each layer g with divide-and-conquer over k range; opt[g][i] monotonicity bounds the k search per midpoint",
        "recurse left and right halves with narrowed k windows",
        "answer <- dp[groups][n-1] with splits from opt choices",
    ],
};

export default module;
