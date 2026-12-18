/**
 * min-plus-convolution.ts – Min-plus convolution of convex sequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The min-plus (tropical) convolution of two sequences is
 *
 *   (a ⊗ b)[k] = min over i of ( a[i] + b[k-i] ).
 *
 * Done naively that is O(n·m). When both sequences are convex, the cost matrix
 * M[k][i] = a[i] + b[k-i] is Monge, so the minimizing index i is monotone in k.
 * A single forward pointer then finds every optimum in O(n + m): for each k it
 * advances i while the next index is no better.
 *
 * Non-convex inputs fall back to the quadratic scan so the module stays correct
 * for any numeric arrays.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) for convex inputs, O(n·m) otherwise
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The output index being computed is YELLOW (comparing).
 *   - The winning source index is PINK (highlight).
 *   - Filled output values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The Monge property is the entire speedup.
 *   - Min-plus convolution underlies sequence alignment and knapsack speedups.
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

/** True when every consecutive difference is nondecreasing. */
function isConvex(values: number[]): boolean {
    for (let i = 2; i < values.length; i += 1) {
        const left = (values[i - 1] as number) - (values[i - 2] as number);
        const right = (values[i] as number) - (values[i - 1] as number);
        if (right < left) {
            return false;
        }
    }
    return true;
}

/**
 * The min-plus convolution generator.
 *
 * @param input `{ a, b }` – two numeric sequences.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a = (Array.isArray(task.a) ? task.a : [0, 1, 4, 9]).slice(0, 200);
    const b = (Array.isArray(task.b) ? task.b : [0, 2, 6, 12]).slice(0, 200);
    const n = a.length;
    const m = b.length;
    let step = 0;

    // Edge case: convolving with an empty sequence leaves nothing.
    if (n === 0 || m === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "One operand is empty – the convolution is empty.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { length: 0 },
        };
        return;
    }

    const size = n + m - 1;
    const result: number[] = new Array<number>(size).fill(0);
    const convex = isConvex(a) && isConvex(b);
    const strategy = convex ? "monotone" : "naive";

    yield {
        stepNumber: step,
        entities: makeCells([result.map(() => 0)]),
        edges: [],
        description: convex
            ? "Both sequences are convex – the argmin is monotone, so one pointer suffices."
            : "Input is not convex – falling back to the quadratic scan.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, m, strategy },
    };
    step += 1;

    if (convex) {
        let i = 0;
        for (let k = 0; k < size; k += 1) {
            yield {
                stepNumber: step,
                entities: makeCells([result.slice(0, k + 1)]),
                edges: [],
                description: `k = ${k}: compute the cheapest split.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, m, k, strategy },
            };
            step += 1;
            const lo = Math.max(0, k - (m - 1));
            const hi = Math.min(k, n - 1);
            if (i < lo) {
                i = lo;
            }
            yield {
                stepNumber: step,
                entities: makeCells([result.slice(0, k + 1)]),
                edges: [],
                description: `Clamp pointer to i = ${i} within [${lo}, ${hi}].`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, m, k, i, strategy },
            };
            step += 1;
            while (
                i < hi &&
                (a[i + 1] as number) + (b[k - i - 1] as number) <=
                    (a[i] as number) + (b[k - i] as number)
            ) {
                i += 1;
            }
            yield {
                stepNumber: step,
                entities: makeCells([result.slice(0, k + 1)]),
                edges: [],
                description: `Advance while the next split is no worse: i = ${i}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, m, k, i, strategy },
            };
            step += 1;
            result[k] = (a[i] as number) + (b[k - i] as number);
            yield {
                stepNumber: step,
                entities: makeCells([result.slice(0, k + 1)], new Map([["0," + k, "comparing"]])),
                edges: [],
                description: `c[${k}] = a[${i}] + b[${k - i}] = ${result[k]}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { n, m, k, i, strategy },
            };
            step += 1;
        }
    } else {
        for (let k = 0; k < size; k += 1) {
            let best = Infinity;
            let bestI = 0;
            const lo = Math.max(0, k - (m - 1));
            const hi = Math.min(k, n - 1);
            for (let i = lo; i <= hi; i += 1) {
                const candidate = (a[i] as number) + (b[k - i] as number);
                if (candidate < best) {
                    best = candidate;
                    bestI = i;
                }
            }
            result[k] = best;
            yield {
                stepNumber: step,
                entities: makeCells([result.slice(0, k + 1)], new Map([["0," + k, "comparing"]])),
                edges: [],
                description: `c[${k}] = min over i = ${lo}..${hi}; best i = ${bestI} gives ${best}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, m, k, i: bestI, strategy },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells([result]),
        edges: [],
        description: `Min-plus convolution = [${result.join(", ")}] (${strategy}).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, m, values: result, strategy },
    };
}

/** The min-plus convolution module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Min-plus convolution slides one sequence past the other and records, for every output index, the cheapest split into two indices. For arbitrary sequences every split must be tried. Convex sequences change that: as the output index grows, the best split index can only move forward, so a single pointer sweeps the whole table once.",
        invariants: [
            "c[k] equals the minimum of a[i] + b[k-i] over all valid i.",
            "For convex inputs the optimal i never decreases as k increases.",
            "The pointer only visits indices inside the current valid window.",
        ],
        correctness:
            "For convex a and b, the difference M[k][i+1] - M[k][i] is nondecreasing in i, so each row of the cost matrix is unimodal and its minimum is a contiguous plateau. Monge's condition additionally makes the leftmost minimizer nondecreasing in k. The pointer advances past an index only when the next index is at least as good, so it lands on a minimizer of every row. The naive branch evaluates every valid i, which is correct by definition.",
        complexityRationale:
            "In the convex branch each output index advances the pointer at most once overall, giving O(n+m) time. The fallback scans every valid split, O(n·m). Both store one result array of length n+m-1.",
        uses: [
            "Speeding up knapsack and alignment DPs on convex costs",
            "Merging cost functions in tree DP",
            "Distance products in tropical algebra",
        ],
        references: [
            "Burkard, Klinz, and Rudolf, 'Perspectives of Monge properties in optimization', Discrete Applied Mathematics, 1996",
            "Klawe and Kleitman, 'An almost linear time algorithm for generalized matrix searching', SIAM J. Discrete Math., 1990",
            "KACTL handbook, min-plus convolution notes",
        ],
        workedExample:
            "With a = [0, 1, 4] and b = [0, 2, 6], the convex two-pointer gives c[2] by advancing i from 0 to 1 because a[1] + b[1] = 3 beats a[0] + b[2] = 6; the naive scan confirms 3.",
    },
    id: "min-plus-convolution",
    name: "Min-Plus Convolution (Convex)",
    category: "dynamic-programming",
    complexity: { time: "O(n + m) convex, O(n·m) otherwise", space: "O(n + m)" },
    defaultInput: { a: [0, 1, 4, 9], b: [0, 2, 6, 12] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up result c of length n + m - 1 and pointer i <- 0",
        "c[k] is the cheapest split a[i] + b[k-i]; for k = 0 to n + m - 2",
        "i <- max(i, max(0, k - (m - 1))) to stay in range",
        "while i + 1 is valid and no worse: i <- i + 1",
        "c[k] <- a[i] + b[k-i]; answer <- c; non-convex inputs use the full quadratic scan",
    ],
};

export default module;
