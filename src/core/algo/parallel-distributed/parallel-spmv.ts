/**
 * parallel-spmv.ts - Distributed Sparse Matrix-Vector Product
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Multiplying a sparse matrix by a vector assigns one output entry per matrix
 * row: y[i] is the sum of A[i][k] * x[k] over the nonzeros of row i. In a
 * distributed run the rows are split across workers, and each worker owns the
 * vector entries in its own row range. A worker whose rows touch a column it
 * does not own asks the owner for that value; the returned values are ghost
 * entries. Every worker then computes its rows locally and writes its slice of
 * the output vector.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(nnz / workers + communication) with nnz nonzeros
 *   Space: O(nnz + n) for the matrix and vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first row shows the vector entries and which worker owns each.
 *   - The second row shows the output entries as they fill in.
 *   - Ghost values are yellow, completed output entries are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SpmvInput {
    matrix?: number[][];
    x?: number[];
    workers?: number;
}

/** Unique members of values in first-seen order. */
function unique(values: number[]): number[] {
    const out: number[] = [];
    for (const value of values) if (!out.includes(value)) out.push(value);
    return out;
}

/** Row-partitioned sparse matrix-vector product with halo exchange. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SpmvInput | null) ?? {};
    const matrix = (Array.isArray(task.matrix) && task.matrix.length > 0
        ? task.matrix
        : [
              [2, 0, 1, 0],
              [0, 0, 0, 1],
              [1, 0, 0, 0],
              [0, 1, 0, 0],
          ]
    )
        .slice(0, 6)
        .map((row) => (Array.isArray(row) ? row.slice(0, 6).map((value) => Math.trunc(value)) : []));
    const n = matrix.length;
    const x = Array.from({ length: n }, (_v, i) => {
        const given = Array.isArray(task.x) ? task.x[i] : undefined;
        return typeof given === "number" ? Math.trunc(given) : i + 1;
    });
    const workers = Math.max(1, Math.min(typeof task.workers === "number" ? task.workers : 2, n));

    const bounds = Array.from({ length: workers }, (_v, w) => [
        Math.floor((w * n) / workers),
        Math.floor(((w + 1) * n) / workers),
    ]) as [number, number][];
    const workerRows = bounds.map(([start, end]) => Array.from({ length: end - start }, (_v, i) => start + i));
    const owned = bounds.map(([start, end]) => Array.from({ length: end - start }, (_v, i) => start + i));
    const needed = workerRows.map((rows) => unique(rows.flatMap((row) => (matrix[row] ?? []).map((value, col) => (value !== 0 ? col : -1)).filter((col) => col >= 0))));
    const ghosts = needed.map((list, w) => list.filter((col) => !(owned[w] ?? []).includes(col)));

    const y: number[] = Array.from({ length: n }, () => 0);
    const ownerOf = (index: number): number => {
        for (let w = 0; w < workers; w += 1) if ((owned[w] ?? []).includes(index)) return w;
        return -1;
    };

    let step = 0;
    const frame = (
        line: number,
        description: string,
        worker: number,
        activeRows: number[],
        activeGhosts: number[],
        extra: Record<string, number | string | boolean | number[] | number[][] | Record<string, number>[]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let k = 0; k < n; k += 1) {
            const ghost = activeGhosts.includes(k);
            entities.push({
                id: `x-${k}`,
                type: "cell",
                label: `x${k}=${x[k]}`,
                value: x[k] ?? 0,
                state: (ghost ? "comparing" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: k, owner: ownerOf(k) },
            });
        }
        for (let i = 0; i < n; i += 1) {
            const active = activeRows.includes(i);
            entities.push({
                id: `y-${i}`,
                type: "cell",
                label: `y${i}=${y[i]}`,
                value: y[i] ?? 0,
                state: (active ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: i, owner: ownerOf(i) },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                n,
                workers,
                workerRows,
                owned,
                needed,
                ghosts,
                x,
                y: [...y],
                result: matrix.map((row, i) => row.reduce((sum, value, k) => sum + value * (x[k] ?? 0), 0)),
                worker,
                ...extra,
            },
        };
    };

    yield frame(0, `Split ${n} rows across ${workers} worker(s) and start the output vector at zero.`, -1, [], [], {});
    step += 1;

    yield frame(1, `Each worker lists the vector entries its rows read: ${needed.map((list, w) => `W${w}{${list.join(",")}}`).join(" ")}.`, -1, [], [], {});
    step += 1;

    yield frame(2, `Ghost requests: ${ghosts.map((list, w) => `W${w} needs {${list.join(",")}}`).join("; ")}.`, -1, [], ghosts.flat(), {});
    step += 1;

    yield frame(3, "Owning workers send the requested values back as ghost entries.", -1, [], ghosts.flat(), {});
    step += 1;

    for (let w = 0; w < workers; w += 1) {
        const rows = workerRows[w] ?? [];
        const terms: Record<string, number>[] = [];
        for (const row of rows) {
            (matrix[row] ?? []).forEach((value, col) => {
                if (value !== 0) terms.push({ row, col, value, entry: x[col] ?? 0, product: value * (x[col] ?? 0) });
            });
        }
        yield frame(4, `Worker ${w + 1} multiplies each nonzero in rows ${rows.join(",")} by its vector entry.`, w, rows, ghosts[w] ?? [], { terms });
        step += 1;

        for (const row of rows) {
            y[row] = (matrix[row] ?? []).reduce((sum, value, col) => sum + value * (x[col] ?? 0), 0);
        }
        yield frame(5, `Worker ${w + 1} accumulates the products into y entries ${rows.join(",")}.`, w, rows, [], {});
        step += 1;

        yield frame(6, `Worker ${w + 1} writes its output slice and discards its ghosts.`, w, rows, [], {});
        step += 1;
    }

    yield frame(7, `Done: the output vector is ${y.join(", ")}.`, -1, [], [], {});
}

/** The distributed SpMV module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A matrix-vector product is embarrassingly parallel over rows, but sparse rows jump around the vector. If the vector is also partitioned, a worker often needs entries owned by someone else. Fetching exactly those entries once as ghosts turns the irregular access into a local computation, and each worker then writes only its own slice of the result.",
        invariants: [
            "Every worker computes only rows it owns.",
            "A worker reads a vector entry either because it owns it or because it received it as a ghost.",
            "Each output entry is written by exactly one worker.",
        ],
        correctness:
            "For row i owned by worker w, the nonzero columns are a subset of the entries worker w listed as needed. Each needed entry is either owned locally or sent by its owner, so every product A[i][k] * x[k] uses the correct x[k]. Summing those products gives y[i]. Since the row ranges partition all rows, the union of the written slices is the full product.",
        complexityRationale:
            "The nonzeros are visited once across all workers, giving O(nnz / workers) local work plus the ghost messages. The matrix takes O(nnz) space and the vectors O(n), with ghosts bounded by the largest worker's needed set.",
        uses: [
            "Iterative sparse linear solvers such as conjugate gradients",
            "Graph analytics where the adjacency matrix is sparse",
            "PageRank and other sparse propagation kernels on clusters",
        ],
        references: [
            "Saad, Iterative Methods for Sparse Linear Systems, 2003",
            "Kumar et al., Introduction to Parallel Computing, 2003",
        ],
        workedExample:
            "With two workers and the rows (0, 1) and (2, 3), worker one owns x0 and x1. Its rows touch columns 0, 2, and 3, so it requests x2 and x3 as ghosts. Row 0 computes 2*x0 + 1*x2 and row 1 computes 1*x3, giving y0 = 5 and y1 = 4 for x = (1, 2, 3, 4).",
    },
    id: "parallel-spmv",
    name: "Distributed Sparse Matrix-Vector Product",
    category: "parallel-distributed",
    complexity: { time: "O(nnz / workers + communication)", space: "O(nnz + n)" },
    defaultInput: {
        matrix: [
            [2, 0, 1, 0],
            [0, 0, 0, 1],
            [1, 0, 0, 0],
            [0, 1, 0, 0],
        ],
        x: [1, 2, 3, 4],
        workers: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "store the matrix in compressed sparse row form and split the rows across workers",
        "each worker collects the vector entries its rows will read",
        "workers request entries they do not own from the owning worker",
        "owners send those values back as ghost entries",
        "for each owned row, multiply every nonzero by its vector entry",
        "accumulate the products into the output entry for that row",
        "write the output slice and discard the ghosts",
        "done: the pieces together form the full matrix-vector product",
    ],
};

export default module;
