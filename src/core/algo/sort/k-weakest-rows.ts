/**
 * k-weakest-rows.ts - The K Weakest Rows in a Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary matrix represents an army: every row lists its soldiers (1) before
 * its civilians (0). A row is weaker than another when it has fewer soldiers,
 * and rows with equal strength keep their original top-to-bottom order. The
 * task is to return the indices of the k weakest rows.
 *
 * The soldier count of a row is found with binary search instead of a linear
 * count: because every 1 precedes every 0, the first 0 marks the boundary.
 * The rows are then ordered by (strength, original index) and the first k are
 * reported.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows · log cols + rows²) - binary search per row, insertion sort
 *   Space: O(rows) for the strength table and the ordering
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells are drawn in a grid; the probe is YELLOW (comparing).
 *   - Completed soldier cells are GREEN (sorted).
 *   - Strength bars are sorted left to right; the answer rows are PURPLE
 *     (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires each row to be sorted with 1s first; the binary search relies
 *     on that monotonicity.
 *   - Stable: ties are broken by the original row index.
 *   - k larger than the row count simply returns every row.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    matrix: [
        [1, 1, 0, 0],
        [1, 1, 1, 0],
        [1, 0, 0, 0],
        [1, 1, 1, 1],
    ],
    k: 2,
};

/** Render the matrix as grid cells, keyed by "row,col" state overrides. */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const values = matrix[row] as number[];
        for (let col = 0; col < values.length; col += 1) {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(values[col]),
                value: values[col] as number,
                state: states.get(`${row},${col}`) ?? "idle",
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

/** Render the row strengths as bars, in the supplied order. */
function makeBars(
    order: number[],
    strengths: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return order.map((row, position) => ({
        id: `row-${row}`,
        type: "bar" as const,
        label: `r${row}:${strengths[row] ?? 0}`,
        value: strengths[row] ?? 0,
        state: states.get(position) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, position },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][]; k?: number } | null) ?? {};
    const matrix = Array.isArray(task.matrix)
        ? task.matrix.map((row) => [...row])
        : DEFAULT_INPUT.matrix;
    const k = typeof task.k === "number" ? Math.max(0, Math.trunc(task.k)) : DEFAULT_INPUT.k;
    const rows = matrix.length;
    const cols = rows > 0 ? ((matrix[0] as number[]).length ?? 0) : 0;

    let step = 0;
    const strengths: number[] = new Array<number>(rows).fill(0);
    const soldierCells = new Set<string>();
    const soldierStates = (): Map<string, EntityState> =>
        new Map(Array.from(soldierCells, (key): [string, EntityState] => [key, "sorted"]));

    const gridFrame = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, ...extra },
    });

    const barFrame = (
        description: string,
        line: number,
        order: number[],
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(order, strengths, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { rows, cols, k, ...extra },
    });

    if (rows === 0) {
        yield barFrame("Done: an empty matrix has no rows to rank.", 7, []);
        return;
    }

    yield gridFrame("Initial matrix - count soldiers in each row.", 0, new Map(), {});
    step += 1;

    // Phase 1: binary search the soldier boundary of every row.
    for (let row = 0; row < rows; row += 1) {
        const values = matrix[row] as number[];
        let lo = 0;
        let hi = cols;
        yield gridFrame(`Row ${row}: start binary search in [0, ${cols}].`, 1, soldierStates(), {
            row,
            lo,
            hi,
        });
        step += 1;

        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            const value = values[mid] ?? 0;
            const states = soldierStates();
            states.set(`${row},${mid}`, "comparing");
            yield {
                stepNumber: step,
                entities: makeCells(matrix, states),
                edges: [],
                description: `Row ${row}: cell ${mid} is ${value}; shrink to [${lo}, ${hi}].`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows, cols, row, lo, hi, mid },
            };
            step += 1;
            if (value === 1) lo = mid + 1;
            else hi = mid;
        }

        strengths[row] = lo;
        for (let col = 0; col < lo; col += 1) soldierCells.add(`${row},${col}`);
        const doneStates = soldierStates();
        yield {
            stepNumber: step,
            entities: makeCells(matrix, doneStates),
            edges: [],
            description: `Row ${row} has ${lo} soldier(s), so its strength is ${lo}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows, cols, row, strength: lo },
        };
        step += 1;
    }

    // Phase 2: order rows by (strength, index) with insertion sort.
    const order = Array.from({ length: rows }, (_, index) => index);
    yield barFrame(`Strengths [${strengths.join(", ")}] - now order them weakest first.`, 4, [
        ...order,
    ]);
    step += 1;

    for (let i = 1; i < order.length; i += 1) {
        const current = order[i] as number;
        let j = i - 1;
        while (j >= 0) {
            const other = order[j] as number;
            const currentKey = strengths[current] as number;
            const otherKey = strengths[other] as number;
            const compareStates = new Map<number, EntityState>([
                [j, "comparing"],
                [j + 1, "swapped"],
            ]);
            yield {
                stepNumber: step,
                entities: makeBars(order, strengths, compareStates),
                edges: [],
                description: `Compare row ${other} (${otherKey}) with row ${current} (${currentKey}).`,
                codeLineNumber: 5,
                layout: "array",
                meta: { rows, cols, k, left: otherKey, right: currentKey },
            };
            step += 1;
            if (otherKey < currentKey || (otherKey === currentKey && other < current)) break;
            order[j + 1] = other;
            order[j] = current;
            j -= 1;
        }
    }

    yield barFrame(
        `Ordered weakest first: [${order.join(", ")}].`,
        6,
        [...order],
        new Map(order.map((_, position) => [position, "sorted" as EntityState])),
    );
    step += 1;

    const answer = order.slice(0, Math.min(k, rows));
    const finalStates = new Map<number, EntityState>(
        order.map((_, position) => [position, position < answer.length ? "pivot" : "idle"]),
    );
    yield barFrame(
        `Done: the ${answer.length} weakest row(s) are [${answer.join(", ")}].`,
        7,
        [...order],
        finalStates,
        { answer },
    );
}

/** The K Weakest Rows module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rows are ranked by how many soldiers they hold, with ties broken by position. Since each row is a block of 1s followed by 0s, binary search finds the boundary in logarithmic time instead of counting every cell. A stable sort on the strength then puts the weakest rows first.",
        invariants: [
            "For the row under search, all cells before lo are 1 and all cells from hi on are 0.",
            "strength[r] equals the number of 1s in row r once that row is processed.",
            "The ordering is nondecreasing in strength and, on ties, in original index.",
        ],
        correctness:
            "The binary search maintains that the answer lies in [lo, hi]; when lo meets hi it equals the count of leading 1s. Ordering by the pair (strength, index) is exactly the problem's comparison rule, so the first k entries are the k weakest rows. Stability of insertion sort preserves index order for equal strengths because the comparator never places a larger index first.",
        complexityRationale:
            "Each row costs O(log cols) binary-search probes, for O(rows · log cols) total. Insertion sort performs O(rows²) comparisons in the worst case, which dominates when rows are many. Storage is one strength per row plus the ordering, O(rows).",
        uses: [
            "Ranking candidates by a cheap monotone score",
            "Tie-breaking rankings with a stable secondary key",
            "Teaching the boundary-search pattern on sorted binary rows",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th ed., Chapter 2",
            "LeetCode 1337, The K Weakest Rows in a Matrix",
        ],
        workedExample:
            "For [[1,1,0,0],[1,1,1,0],[1,0,0,0],[1,1,1,1]] the strengths are [2, 3, 1, 4]. Sorting by (strength, index) gives rows [2, 0, 1, 3]; with k = 2 the answer is [2, 0].",
    },
    id: "k-weakest-rows",
    name: "K Weakest Rows",
    category: "sorting",
    complexity: { time: "O(rows² + rows log cols)", space: "O(rows)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the binary matrix and the target count k",
        "for each row r: lo ← 0; hi ← number of columns",
        "while lo < hi: mid ← (lo + hi) / 2; if row[mid] = 1 then lo ← mid + 1 else hi ← mid",
        "strength[r] ← lo (the count of soldiers in row r)",
        "order rows by (strength, index) with insertion sort",
        "on a tie, the smaller original index comes first",
        "after ordering: take the first k row indices",
        "done: return the k weakest row indices",
    ],
};

export default module;
