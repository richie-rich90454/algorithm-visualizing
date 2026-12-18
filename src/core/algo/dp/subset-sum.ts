/**
 * subset-sum.ts – Subset Sum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Subset sum asks: given a set of numbers, is there a subset summing exactly
 * to a target T? The boolean DP:
 *
 *   dp[i][s] = dp[i-1][s] OR dp[i-1][s - a[i]]
 *
 * over items i and sums s. dp[i][s] is true iff a subset of the first i items
 * sums to s.
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·T)
 *   Space: O(n·T) (or O(T) with a boolean array)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Reachable cells are GREEN (sorted).
 *   - The target cell is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The "reachability" DP template.
 *   - Related to the knapsack and to partitioning problems.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The boolean DP table (as 0/1 numbers).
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
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? (value ? "sorted" : "unvisited"),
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

/**
 * The Subset Sum generator.
 *
 * @param input `{ numbers, target }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numbers?: number[]; target?: number } | null) ?? {};
    const numbers = (Array.isArray(task.numbers) ? task.numbers : [2, 3, 7, 8, 10])
        .slice(0, 10)
        .map((v) => Math.max(0, Math.floor(Number(v)) || 0));
    const target =
        typeof task.target === "number" && Number.isFinite(task.target)
            ? Math.max(0, Math.min(100, Math.floor(task.target)))
            : 11;

    const rows = numbers.length + 1;
    const cols = Math.max(0, target + 1);
    let step = 0;

    // dp[i][s] as 0/1 numbers for display.
    const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    dp[0][0] = 1;

    // Frame 0: the initialized table (dp[0][0] = 1).
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Subset sum: can a subset of [${numbers.join(", ")}] sum to ${target}?`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, cols },
    };
    step += 1;

    // Fill the table.
    for (let i = 1; i <= numbers.length; i += 1) {
        const num = numbers[i - 1] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Item ${i} (value ${num}): iterate sums from 0 to ${target}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows, cols, i },
        };
        step += 1;
        for (let s = 0; s <= target; s += 1) {
            const skip = dp[i - 1]?.[s] ?? 0;
            let reachable = skip;
            if (s >= num && (dp[i - 1]?.[s - num] ?? 0) === 1) {
                reachable = 1;
            }
            dp[i][s] = reachable;

            const states = new Map<string, EntityState>([[`${i},${s}`, "comparing"]]);
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `After item ${i} (value ${num}): sum ${s} reachable = ${reachable === 1}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { rows, cols },
            };
            step += 1;
        }
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Item ${i}: skip and take transitions offered for every sum.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows, cols, i },
        };
        step += 1;
    }

    const solvable = dp[numbers.length]?.[target] === 1;
    const finalStates = new Map<string, EntityState>([
        [`${numbers.length},${target}`, "comparing"],
    ]);

    yield {
        stepNumber: step,
        entities: makeCells(dp, finalStates),
        edges: [],
        description: solvable
            ? `Yes – a subset sums to ${target}.`
            : `No subset sums to ${target}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows, cols, solvable },
    };
}

/** The Subset Sum module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Subset sum asks whether some subset of a set of numbers adds up exactly to a target. The boolean DP cell reachable[i][s] is true if a subset of the first i numbers sums to s. For each number the choice is skip it or take it, the latter requiring the remainder sum to be reachable with earlier numbers only.",
        invariants: [
            "reachable[i][s] records whether the first i numbers can make sum s.",
            "reachable[0][0] is true and reachable[0][s] is false for s > 0.",
            "Taking number a[i] requires reachable[i-1][s-a[i]].",
        ],
        correctness:
            "Any subset of the first i numbers either excludes the i-th, giving reachable[i-1][s], or includes it, giving reachable[i-1][s-a[i]]. These cases are exhaustive, so the OR is exact. Induction over i makes reachable[n][target] the correct answer, and backtracking finds a witnessing subset.",
        complexityRationale:
            "Filling (n+1) by (target+1) cells costs O(n*T) time, pseudo-polynomial in the numeric target. The table uses O(n*T) space, reducible to O(T) with a single boolean array updated backward.",
        uses: [
            "Partitioning problems and equal-sum splits",
            "Knapsack-style feasibility checks",
            "Cryptographic subset-sum constructions",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Section 15.1",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
        ],
        workedExample:
            "For numbers [2,3,7,8,10] and target 11, the DP marks 11 reachable when it reaches 3+8. Backtracking from reachable[5][11] returns the subset {3, 8}.",
    },
    id: "subset-sum",
    name: "Subset Sum",
    category: "dynamic-programming",
    complexity: { time: "O(n·T)", space: "O(n·T)" },
    // 3 + 8 = 11, so the target is reachable.
    defaultInput: { numbers: [2, 3, 7, 8, 10], target: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up reachable table with reachable[0][0] <- true",
        "reachable[i][s] holds whether first i items reach sum s; reachable[i][s] <- reachable[i-1][s] or reachable[i-1][s-num]",
        "iterate items outer and sums inner over the table",
        "each item offers skip versus take transitions per sum",
        "takes require the remainder sum from the prior row; answer <- reachable[n][target] with subset backtraced",
    ],
};

export default module;
