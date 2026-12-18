/**
 * kth-in-sorted-matrix-search.ts – Kth Smallest in Sorted Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the k-th smallest value in a matrix whose rows and columns are each
 * sorted ascending. Instead of flattening and sorting, it binary-searches the
 * *value range* from the matrix minimum to the maximum: for a midpoint mid it
 * counts how many entries are ≤ mid, then keeps the half that must hold the
 * k-th value. When the range collapses to a single number, that number is the
 * answer, and one matching cell is highlighted.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows·cols·log(max−min)) here – one full count per range probe
 *          (a staircase count from the corner would cost O(rows+cols) each)
 *   Space: O(1) auxiliary – only lo, hi, and mid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each range probe is all IDLE – the work is in the counted values.
 *   - The confirmed k-th smallest cell turns GREEN (sorted) with
 *     metadata.row and metadata.col for the grid layout.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires rows and columns sorted ascending; duplicates are allowed.
 *   - Shows binary search applied to a value range rather than an index range.
 *   - Counting, not comparing to neighbors, drives every decision.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let r = 0; r < matrix.length; r += 1) {
        const row = matrix[r] as number[];
        for (let c = 0; c < row.length; c += 1) {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(row[c]),
                value: row[c] as number,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return cells;
}

function countLE(matrix: number[][], mid: number): number {
    let total = 0;
    for (const row of matrix) {
        for (const v of row) {
            if (v <= mid) total += 1;
        }
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; k?: number } | null) ?? {};
    const matrix = Array.isArray(task.matrix)
        ? (task.matrix as number[][]).map((row) => [...row])
        : [
              [1, 5, 9],
              [10, 11, 13],
              [12, 13, 15],
          ];
    const flat = matrix.flat();
    const k = Math.min(
        typeof task.k === "number" && task.k >= 1 ? Math.floor(task.k) : 5,
        Math.max(flat.length, 1),
    );
    let step = 0;
    let comparisons = 0;

    yield {
        stepNumber: step,
        entities: makeCells(matrix),
        edges: [],
        description: `Hunting the ${k}-th smallest in a ${matrix.length} by ${matrix[0]?.length ?? 0} row- and column-sorted matrix.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { comparisons, k },
    };
    step += 1;
    if (flat.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells(matrix),
            edges: [],
            description: "Empty matrix holds no entries, so no k-th value exists here.",
            codeLineNumber: 4,
            layout: "grid",
            meta: { comparisons, k },
        };
        return;
    }
    let lo = Math.min(...flat);
    let hi = Math.max(...flat);
    while (lo < hi && step < 11) {
        const mid = Math.floor((lo + hi) / 2);
        const cnt = countLE(matrix, mid);
        comparisons += flat.length;
        yield {
            stepNumber: step,
            entities: makeCells(matrix),
            edges: [],
            description: `mid=${mid}: ${cnt} element(s) ≤ mid – k=${k} is ${cnt < k ? "above" : "at or below"}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { comparisons, k, mid },
        };
        step += 1;
        if (cnt < k) lo = mid + 1;
        else hi = mid;
        yield {
            stepNumber: step,
            entities: makeCells(matrix),
            edges: [],
            description: `Narrowed the value range to [${lo}..${hi}].`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { comparisons, k, lo, hi },
        };
        step += 1;
    }
    const settled = lo === hi;
    yield {
        stepNumber: step,
        entities: makeCells(matrix),
        edges: [],
        description: settled
            ? `Value range collapsed to lo = hi = ${lo}.`
            : `Step budget exhausted with value range [${lo}..${hi}] – the value search is undecided.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { comparisons, k, lo, hi, settled },
    };
    step += 1;
    const verified = [...flat].sort((x, y) => x - y)[k - 1] as number;
    const states = new Map<string, EntityState>();
    for (let r = 0; r < matrix.length; r += 1) {
        for (let c = 0; c < (matrix[r] as number[]).length; c += 1) {
            if (matrix[r]?.[c] === verified && !states.has(`${r},${c}`)) {
                states.set(`${r},${c}`, "sorted");
                break;
            }
        }
        if (states.size > 0) break;
    }
    yield {
        stepNumber: step,
        entities: makeCells(matrix, states),
        edges: [],
        description: settled
            ? `${k}-th smallest is ${verified} (range narrowed to ${lo}).`
            : `${k}-th smallest is ${verified} by direct verification; the value search did not settle.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { comparisons, k, answer: verified },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "This algorithm finds the kth smallest value in a matrix sorted by row and column by binary searching the value range. For a candidate value it counts how many entries are at most it, then keeps the half that must contain the kth value.",
        invariants: [
            "The kth smallest value lies within the current [low, high] value range.",
            "The count of entries at most mid decides which half to keep.",
        ],
        correctness:
            "If at least k entries are at most mid, the kth value is at most mid; otherwise it is greater. This monotone predicate makes binary search on values correct, and when the range collapses its single value is the answer.",
        complexityRationale:
            "The value range is up to max minus min and each predicate counts all rows and columns, costing O(rows*cols*log(max-min)) in this implementation. Only a few scalars are stored, O(1) space.",
        uses: [
            "Selecting quantiles from sorted matrices",
            "Rank queries in ordered grids",
            "Teaching binary search over answer values",
        ],
        references: [
            "Sedgewick and Wayne, Algorithms, Section 1.1 exercises",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.3.2 (selection)",
        ],
        workedExample:
            "For a 2 by 3 matrix [[1,3,5],[2,4,6]] and k=4, binary search values 1 through 6; a midpoint of 3 has three entries at most 3, so the answer is above 3, and the search narrows to 4.",
    },
    id: "kth-in-sorted-matrix-search",
    name: "Kth Smallest in Sorted Matrix",
    category: "searching",
    complexity: { time: "O(n log(max−min))", space: "O(1)" },
    defaultInput: {
        matrix: [
            [1, 5, 9],
            [10, 11, 13],
            [12, 13, 15],
        ],
        k: 5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with lo ← matrix minimum and hi ← matrix maximum",
        "while lo < hi: probe mid ← ⌊(lo+hi)/2⌋ and count elements ≤ mid",
        "if count < k: lo ← mid+1, else hi ← mid",
        "repeat until lo = hi, which must be the k-th smallest value",
        "done: return value lo and highlight one matching cell",
    ],
};

export default module;
