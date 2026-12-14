/**
 * wavefront-parallel-dp.ts - Wavefront Parallelism for Edit Distance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The edit distance table D[i][j] depends on its top, left, and diagonal
 * neighbors, so a cell cannot start until those are ready. Along an
 * anti-diagonal i + j = d, every dependency lies on diagonal d - 1 or d - 2,
 * so all cells of one anti-diagonal are independent and can run in parallel.
 * Processing the table diagonal by diagonal is the wavefront method: the
 * parallel time is the number of diagonals, m + n + 1, while the total work is
 * still the number of cells. This module shows each wavefront, its width, and
 * the barrier between consecutive waves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m + n) parallel steps, O(m * n) total work
 *   Space: O(m * n) for the table, O(min(m, n)) with a rolling frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per table entry, positioned by row and column.
 *   - The current anti-diagonal is highlighted; completed cells turn green.
 *   - Meta reports the diagonal index, its width, and the final distance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WavefrontInput {
    a?: string;
    b?: string;
}

interface TableState {
    values: number[][];
    rows: number;
    cols: number;
    a: string;
    b: string;
}

/** Build grid cells for one frame. */
function makeCells(
    table: TableState,
    active: Set<string>,
    fresh: Set<string>,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < table.rows; i += 1) {
        for (let j = 0; j < table.cols; j += 1) {
            const value = table.values[i]![j]!;
            const known = Number.isFinite(value);
            const key = `${i},${j}`;
            let state: EntityState = known ? "sorted" : "idle";
            if (fresh.has(key)) state = "comparing";
            if (active.has(key)) state = "active";
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: known ? String(value) : ".",
                value: known ? value : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: i,
                    col: j,
                    diagonal: i + j,
                    value: known ? value : -1,
                    charA: i > 0 ? (table.a[i - 1] ?? "") : "",
                    charB: j > 0 ? (table.b[j - 1] ?? "") : "",
                },
            });
        }
    }
    return entities;
}

/** The wavefront edit-distance generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as WavefrontInput | null) ?? {};
    const a = typeof task.a === "string" ? task.a : "PARALLEL";
    const b = typeof task.b === "string" ? task.b : "DISTRIBUTED";
    const rows = a.length + 1;
    const cols = b.length + 1;
    const values: number[][] = Array.from({ length: rows }, () =>
        Array<number>(cols).fill(Number.POSITIVE_INFINITY),
    );
    const table: TableState = { values, rows, cols, a, b };
    let step = 0;

    const meta = (extra: Record<string, number | string | boolean> = {}) => ({
        rows,
        cols,
        a: a.length,
        b: b.length,
        diagonal: -1,
        width: 0,
        completed: 0,
        criticalPath: rows + cols - 1,
        distance: -1,
        ...extra,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(table, new Set(), new Set()),
        edges: [],
        description: `Allocating a ${rows} by ${cols} table to align "${a}" with "${b}".`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ phase: "setup" }),
    };

    for (let j = 0; j < cols; j += 1) values[0]![j] = j;
    for (let i = 0; i < rows; i += 1) values[i]![0] = i;
    yield {
        stepNumber: step++,
        entities: makeCells(table, new Set(), new Set()),
        edges: [],
        description: `Initialized row zero and column zero: deleting or inserting i characters costs i.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta({ phase: "init", completed: rows + cols - 1 }),
    };

    const maxDiagonal = rows + cols - 2;
    let widest = 0;
    for (let d = 1; d <= maxDiagonal; d += 1) {
        const cells: Array<[number, number]> = [];
        const low = Math.max(0, d - (cols - 1));
        const high = Math.min(rows - 1, d);
        for (let i = low; i <= high; i += 1) cells.push([i, d - i]);
        widest = Math.max(widest, cells.length);
        const active = new Set(cells.map(([i, j]) => `${i},${j}`));

        yield {
            stepNumber: step++,
            entities: makeCells(table, active, new Set()),
            edges: [],
            description: `Wavefront ${d} of ${maxDiagonal}: ${cells.length} cell(s) are ready because their dependencies lie on earlier diagonals.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ phase: "wave-start", diagonal: d, width: cells.length, widest }),
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, active, new Set()),
            edges: [],
            description: `Running the ${cells.length} cell(s) of diagonal ${d} in parallel: ${cells
                .map(([i, j]) => `(${i},${j})`)
                .join(" ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ phase: "parallel", diagonal: d, width: cells.length, widest }),
        };

        if (d === 2) {
            const i = 1;
            const j = 1;
            const match = a[0] === b[0];
            yield {
                stepNumber: step++,
                entities: makeCells(table, new Set([`${i},${j}`]), new Set()),
                edges: [],
                description: `Cell (1,1) compares "${a[0]}" with "${b[0]}": cost is ${match ? 0 : 1} because they ${match ? "match" : "differ"}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta({ phase: "cost", diagonal: d, width: 1, widest, cost: match ? 0 : 1 }),
            };
        }

        const fresh = new Set<string>();
        for (const [i, j] of cells) {
            const cost = i > 0 && j > 0 && a[i - 1] === b[j - 1] ? 0 : 1;
            const top = (values[i - 1]?.[j] ?? Number.POSITIVE_INFINITY) + 1;
            const left = (values[i]?.[j - 1] ?? Number.POSITIVE_INFINITY) + 1;
            const diagonal = (values[i - 1]?.[j - 1] ?? Number.POSITIVE_INFINITY) + cost;
            values[i]![j] = Math.min(top, left, diagonal);
            fresh.add(`${i},${j}`);
        }

        yield {
            stepNumber: step++,
            entities: makeCells(table, new Set(), fresh),
            edges: [],
            description: `Diagonal ${d} computed: ${cells.map(([i, j]) => `D[${i}][${j}] = ${values[i]![j]}`).join(", ")}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ phase: "compute", diagonal: d, width: cells.length, widest }),
        };

        yield {
            stepNumber: step++,
            entities: makeCells(table, new Set(), new Set()),
            edges: [],
            description: `Barrier: diagonal ${d} is complete before diagonal ${d + 1} starts.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta({ phase: "barrier", diagonal: d, width: cells.length, widest }),
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(table, new Set(), new Set()),
        edges: [],
        description: `Done: the edit distance between "${a}" and "${b}" is ${values[rows - 1]![cols - 1]}, reached after ${maxDiagonal} wavefronts with a widest wave of ${widest} cells.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({
            phase: "done",
            diagonal: maxDiagonal,
            widest,
            distance: values[rows - 1]![cols - 1],
            totalWork: (rows - 1) * (cols - 1),
        }),
    };
}

/** The wavefront module. */
const module: AlgorithmModule = {
    id: "wavefront-parallel-dp",
    name: "Wavefront Parallel DP",
    category: "parallel-distributed",
    complexity: { time: "O(m + n) parallel steps", space: "O(m * n)" },
    defaultInput: { a: "PARALLEL", b: "DISTRIBUTED" },
    visualType: "grid",
    run,
    pseudocode: [
        "read strings a and b and allocate the (m+1) by (n+1) table",
        "initialize row zero and column zero with their indices",
        "for each anti-diagonal d from 1 to m+n",
        "in parallel, for every cell (i, j) with i+j = d",
        "cost is zero when a[i-1] equals b[j-1], otherwise one",
        "D[i][j] = min(D[i-1][j]+1, D[i][j-1]+1, D[i-1][j-1]+cost)",
        "synchronize so the whole diagonal finishes before the next starts",
        "done: D[m][n] is the edit distance",
    ],
    education: {
        intuition:
            "Fill the table in diagonals instead of rows. A cell needs its top, left, and diagonal neighbors, and all three sit on the two diagonals just before it, never on its own diagonal. That makes every cell on one anti-diagonal independent, so a parallel machine can compute the whole wave at once and wait at a barrier before the next. The number of waves is the table's height plus width, which is the critical path.",
        invariants: [
            "Every cell on diagonal d depends only on cells with diagonal d-1 or d-2.",
            "After a barrier, all cells with diagonal at most d are final.",
            "The final value D[m][n] equals the sequential edit distance.",
        ],
        correctness:
            "By induction on the diagonal, assume all earlier diagonals are final. Each cell on diagonal d takes the minimum over its three legal predecessors, which are exactly the deletion, insertion, and substitution transitions of the edit-distance recurrence, and those predecessors are final by the induction hypothesis. Cells on the same diagonal never read each other, so computing them in any order or simultaneously gives the same result. The last cell is therefore the usual edit distance.",
        complexityRationale:
            "There are (m+1)+(n+1)-1 diagonals, so the parallel depth is O(m+n). Each cell is computed once with constant work, so the total work stays O(m*n). The table itself uses O(m*n) space, though only the previous two diagonals are needed for the final value.",
        uses: [
            "Sequence alignment kernels on GPUs and systolic arrays",
            "Parallel shortest-path and dynamic-programming on grids",
            "Teaching dependency analysis and critical-path bounds",
        ],
        references: [
            "Leiserson and Saxe, Retiming Synchronous Circuitry, 1991 (wavefront scheduling)",
            "Needleman and Wunsch, A General Method Applicable to the Search for Similarities, 1970",
            "Karp, Miller, and Winograd, The Organization of Computations for Uniform Recurrence Equations, 1967",
        ],
        workedExample:
            "Aligning AB with BA builds a 3 by 3 table. Diagonal 2 has cells (1,1) and (2,0). Cell (1,1) compares A with B, so its cost is 1, and its best predecessor gives D[1][1] = 1. The final D[2][2] = 2, matching the two substitutions or one delete plus one insert.",
    },
};

export default module;
