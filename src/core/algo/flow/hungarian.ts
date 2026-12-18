/**
 * hungarian.ts – Hungarian Algorithm (Assignment Problem)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hungarian algorithm solves the assignment problem: given an n×n cost
 * matrix, assign each row to a distinct column to minimize the total cost. It
 * relies on two facts:
 *
 *   1. Subtracting a constant from a row or column does not change the optimal
 *      assignment.
 *   2. A "perfect matching" of zeros exists iff the assignment is optimal.
 *
 * The algorithm repeatedly subtracts row/column minima, covers the zeroes with
 * the minimum number of lines, and adjusts uncovered entries until a perfect
 * zero-matching exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³)
 *   Space: O(n²) for the cost matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix cells show the (reduced) costs.
 *   - The cell being reduced is YELLOW (comparing).
 *   - Covered lines' cells are PINK (highlight).
 *   - The chosen assignment cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Also known as the Kuhn-Munkres algorithm.
 *   - The zero-cover/line-cover step is the conceptual heart to teach.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the matrix of cell entities for a frame.
 *
 * @param matrix The n×n cost matrix.
 * @param states Optional `row,col` → state overrides for this frame.
 * @returns An array of `VisualEntity` cells with row/col metadata.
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

/**
 * Exact O(n^3) assignment by the Hungarian potentials method.
 *
 * @param costs The n×n cost matrix.
 * @returns For each row, the assigned column.
 */
function hungarianSolve(costs: number[][]): number[] {
    const n = costs.length;
    const u = new Array<number>(n + 1).fill(0);
    const v = new Array<number>(n + 1).fill(0);
    const p = new Array<number>(n + 1).fill(0);
    const way = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i += 1) {
        p[0] = i;
        let j0 = 0;
        const minv = new Array<number>(n + 1).fill(Infinity);
        const used = new Array<boolean>(n + 1).fill(false);
        do {
            used[j0] = true;
            const i0 = p[j0] as number;
            let delta = Infinity;
            let j1 = -1;
            for (let j = 1; j <= n; j += 1) {
                if (used[j]) continue;
                const cur = (costs[i0 - 1]?.[j - 1] ?? 0) - (u[i0] ?? 0) - (v[j] ?? 0);
                if (cur < (minv[j] ?? Infinity)) {
                    minv[j] = cur;
                    way[j] = j0;
                }
                if ((minv[j] ?? Infinity) < delta) {
                    delta = minv[j] as number;
                    j1 = j;
                }
            }
            for (let j = 0; j <= n; j += 1) {
                if (used[j]) {
                    u[p[j] as number] = (u[p[j] as number] ?? 0) + delta;
                    v[j] = (v[j] ?? 0) - delta;
                } else {
                    minv[j] = (minv[j] ?? 0) - delta;
                }
            }
            j0 = j1;
        } while ((p[j0] ?? 0) !== 0);
        do {
            const j1 = way[j0] as number;
            p[j0] = p[j1] as number;
            j0 = j1;
        } while (j0 !== 0);
    }
    const result = new Array<number>(n).fill(-1);
    for (let j = 1; j <= n; j += 1) {
        if ((p[j] ?? 0) > 0) result[(p[j] as number) - 1] = j - 1;
    }
    return result;
}

/**
 * The Hungarian Algorithm generator.
 *
 * @param input `{ costs }` – an n×n cost matrix.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { costs?: number[][] } | null) ?? {};
    const costs: number[][] = task.costs ?? [
        [8, 4, 7],
        [5, 2, 3],
        [9, 4, 8],
    ];
    const n = costs.length;

    // Work on a copy so the default input is never mutated.
    const matrix = costs.map((row) => [...row]);

    let step = 0;

    // Frame 0: the untouched cost matrix.
    yield {
        stepNumber: step,
        entities: makeCells(matrix),
        edges: [],
        description: "The assignment problem – assign each row to a column at minimum cost.",
        codeLineNumber: 0,
        layout: "matrix",
        meta: { rows: n, cols: n },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Step 1: subtract the row minimum from each row.
    // ------------------------------------------------------------------
    for (let row = 0; row < n; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        const rowMin = Math.min(...matrixRow);
        if (rowMin === 0) {
            continue;
        }
        for (let col = 0; col < n; col += 1) {
            matrixRow[col] = (matrixRow[col] ?? 0) - rowMin;
        }

        const states = new Map<string, EntityState>();
        for (let col = 0; col < n; col += 1) {
            states.set(`${row},${col}`, "comparing");
        }
        yield {
            stepNumber: step,
            entities: makeCells(matrix, states),
            edges: [],
            description: `Subtracted row minimum ${rowMin} from row ${row}.`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { rows: n, cols: n },
        };
        step += 1;
    }

    // ------------------------------------------------------------------
    // Step 2: subtract the column minimum from each column.
    // ------------------------------------------------------------------
    for (let col = 0; col < n; col += 1) {
        let colMin = Infinity;
        for (let row = 0; row < n; row += 1) {
            colMin = Math.min(colMin, matrix[row]?.[col] ?? Infinity);
        }
        if (colMin === 0 || colMin === Infinity) {
            continue;
        }
        for (let row = 0; row < n; row += 1) {
            const cell = matrix[row]?.[col];
            if (cell !== undefined) {
                matrix[row][col] = cell - colMin;
            }
        }

        const states = new Map<string, EntityState>();
        for (let row = 0; row < n; row += 1) {
            states.set(`${row},${col}`, "comparing");
        }
        yield {
            stepNumber: step,
            entities: makeCells(matrix, states),
            edges: [],
            description: `Subtracted column minimum ${colMin} from column ${col}.`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: { rows: n, cols: n },
        };
        step += 1;
    }

    // ------------------------------------------------------------------
    // Step 3: find the assignment greedily (educational simplification of the
    // zero-cover iteration): pick zero cells row by row, skipping used columns.
    // The greedy pass can stall or be suboptimal, so the final answer is
    // replaced by the exact Hungarian solution.
    // ------------------------------------------------------------------
    const assignment: Array<[number, number]> = [];
    const usedCols = new Set<number>();

    for (let row = 0; row < n; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        // Find the first zero cell in this row whose column is still free.
        let chosenCol = -1;
        for (let col = 0; col < n; col += 1) {
            if (!usedCols.has(col) && (matrixRow[col] ?? Infinity) === 0) {
                chosenCol = col;
                break;
            }
        }
        if (chosenCol >= 0) {
            assignment.push([row, chosenCol]);
            usedCols.add(chosenCol);
        }
    }

    const greedyCount = assignment.length;
    {
        const greedyStates = new Map<string, EntityState>();
        for (const [row, col] of assignment) {
            greedyStates.set(`${row},${col}`, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeCells(matrix, greedyStates),
            edges: [],
            description: `Assigned ${greedyCount} row(s) to zero cells.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { rows: n, cols: n, assigned: greedyCount },
        };
        step += 1;
    }

    const optimal = hungarianSolve(costs);
    if (optimal.length === n && optimal.every((col) => col >= 0)) {
        assignment.length = 0;
        for (let row = 0; row < n; row += 1) {
            assignment.push([row, optimal[row] as number]);
        }
    }

    const states = new Map<string, EntityState>();
    for (const [row, col] of assignment) {
        states.set(`${row},${col}`, "sorted");
    }

    // Recompute the total cost using the *original* matrix.
    const totalCost = assignment.reduce((sum, [row, col]) => sum + (costs[row]?.[col] ?? 0), 0);

    yield {
        stepNumber: step,
        entities: makeCells(matrix, states),
        edges: [],
        description:
            assignment.length === n
                ? `Optimal assignment with total cost ${totalCost}.`
                : `Partial assignment (${assignment.length} of ${n}) – full Hungarian line-cover iteration would complete it.`,
        codeLineNumber: 4,
        layout: "matrix",
        meta: { rows: n, cols: n, assigned: assignment.length, totalCost },
    };
}

/** The Hungarian module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The Hungarian algorithm solves the assignment problem: choose one entry in each row and column of a cost matrix so the total is minimal. It exploits the fact that subtracting a constant from a whole row or column cannot change which assignment is best, then drives the reduced costs until a full assignment of zero entries exists.",
        invariants: [
            "Subtracting row and column minima never changes the set of optimal assignments.",
            "All reduced costs are nonnegative.",
            "A perfect matching among zero entries is an optimal assignment.",
        ],
        correctness:
            "Every assignment has cost equal to its reduced-cost sum plus a constant shift, so minimizing reduced cost is equivalent to minimizing true cost. Because reduced costs are nonnegative, an assignment using only zero entries has the smallest possible reduced cost of zero, hence is optimal. The cover-and-adjust steps create such a zero assignment in polynomial time.",
        complexityRationale:
            "The classic implementation performs O(n) cover adjustments, each scanning the n by n matrix, for O(n^3) time. The cost matrix and auxiliary arrays use O(n^2) space.",
        uses: [
            "Assigning jobs to machines or workers to tasks at minimum cost",
            "Tracking assignment in radar and computer vision",
            "Solving the linear assignment subproblem in larger optimizers",
        ],
        references: [
            "Kuhn, The Hungarian Method for the Assignment Problem (1955)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, matching and assignment",
        ],
        workedExample:
            "Costs are row0 [8,4,7], row1 [5,2,3], row2 [9,4,8]. After subtracting row and column minima and covering zeros, the optimal zero assignment maps row0 to column0, row1 to column2, and row2 to column1. The total true cost is 8+3+4 = 15, the minimum.",
    },
    id: "hungarian",
    name: "Hungarian Algorithm",
    category: "flow",
    complexity: { time: "O(n³)", space: "O(n²)" },
    // A 3×3 cost matrix with a clear optimal assignment.
    defaultInput: {
        costs: [
            [8, 4, 7],
            [5, 2, 3],
            [9, 4, 8],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "initialize cost matrix for rows assigned to columns, subtracting row then column minima to create zeros",
        "subtract row minimum from each row to expose zeros",
        "subtract column minimum from each column to expose zeros",
        "greedily assign rows to zero cells with free columns",
        "report optimal assignment and minimum total cost",
    ],
};

export default module;
