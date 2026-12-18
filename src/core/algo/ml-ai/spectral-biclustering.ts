/**
 * spectral-biclustering.ts - Spectral Biclustering
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Spectral biclustering finds a checkerboard pattern inside a data matrix. It
 * removes row and column offsets by double centering, then runs power iteration
 * to extract the leading singular vectors of the centered matrix. The signs of
 * those vectors partition rows and columns into two groups each, and the four
 * resulting blocks summarize where the matrix is systematically high or low.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * rows * cols)
 *   Space: O(rows * cols) for the centered matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The centered matrix is drawn as cells, with one extra column for the row
 *     score u and one extra row for the column score v.
 *   - The vector being updated is highlighted each iteration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BiclusteringInput {
    matrix?: number[][];
    seed?: number;
    iterations?: number;
}

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Euclidean norm of a vector. */
function norm(vector: number[]): number {
    let sum = 0;
    for (const value of vector) sum += value * value;
    return Math.sqrt(sum);
}

/** Scale a vector to unit length, leaving an all-zero vector unchanged. */
function normalize(vector: number[]): number[] {
    const length = norm(vector);
    return length < 1e-12 ? vector.slice() : vector.map((value) => value / length);
}

/** Matrix times vector. */
function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
}

/** Transpose of a matrix. */
function transpose(matrix: number[][]): number[][] {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const result: number[][] = [];
    for (let c = 0; c < cols; c += 1) {
        const row: number[] = [];
        for (let r = 0; r < rows; r += 1) row.push(matrix[r]?.[c] ?? 0);
        result.push(row);
    }
    return result;
}

/** Build the augmented cell grid: data block plus u column and v row. */
function makeCells(
    data: number[][],
    u: number[] | null,
    v: number[] | null,
    active: "none" | "u" | "v" | "groups",
    done: boolean,
): VisualEntity[] {
    const rows = data.length;
    const cols = data[0]?.length ?? 0;
    const entities: VisualEntity[] = [];
    for (let r = 0; r <= rows; r += 1) {
        for (let c = 0; c <= cols; c += 1) {
            let label = "";
            let value = 0;
            let state: EntityState = "idle";
            if (r < rows && c < cols) {
                value = data[r]?.[c] ?? 0;
                label = value.toFixed(2);
                state = done ? "sorted" : "visited";
                if (active === "groups") {
                    const same = (u?.[r] ?? 0) >= 0 === (v?.[c] ?? 0) >= 0;
                    state = same ? "sorted" : "highlight";
                }
            } else if (r < rows && c === cols) {
                const ready = u !== null;
                value = u?.[r] ?? 0;
                label = ready ? value.toFixed(2) : "?";
                state = active === "u" ? "comparing" : ready ? "sorted" : "idle";
            } else if (r === rows && c < cols) {
                const ready = v !== null;
                value = v?.[c] ?? 0;
                label = ready ? value.toFixed(2) : "?";
                state = active === "v" ? "comparing" : ready ? "sorted" : "idle";
            } else {
                label = "u/v";
                state = "idle";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return entities;
}

/** The spectral biclustering generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BiclusteringInput | null) ?? {};
    const matrix = Array.isArray(task.matrix)
        ? task.matrix.map((row) => row.slice())
        : [
              [4, 3, 4, 0, 1, 0],
              [3, 4, 3, 0, 0, 1],
              [4, 3, 4, 1, 0, 0],
              [0, 1, 0, 4, 3, 4],
              [0, 0, 1, 3, 4, 3],
              [1, 0, 0, 4, 3, 4],
          ];
    const rng = makeRng(typeof task.seed === "number" ? task.seed : 11);
    const maxIterations =
        typeof task.iterations === "number"
            ? Math.min(1000, Math.max(1, Math.floor(task.iterations)))
            : 30;
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;

    const rowMeans = matrix.map((row) => row.reduce((a, b) => a + b, 0) / Math.max(1, cols));
    const colMeans: number[] = [];
    let grand = 0;
    for (let c = 0; c < cols; c += 1) {
        let sum = 0;
        for (let r = 0; r < rows; r += 1) sum += matrix[r]?.[c] ?? 0;
        colMeans.push(sum / Math.max(1, rows));
        grand += sum;
    }
    grand /= Math.max(1, rows * cols);

    const centered = matrix.map((row, r) =>
        row.map((value, c) => value - (rowMeans[r] ?? 0) - (colMeans[c] ?? 0) + grand),
    );

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(matrix, null, null, "none", false),
        edges: [],
        description: `Read a ${rows}-by-${cols} data matrix.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { rows, cols },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(centered, null, null, "none", false),
        edges: [],
        description: `Double centered: subtract row means (${rowMeans.map((m) => m.toFixed(2)).join(", ")}) and column means, then add the grand mean ${grand.toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "matrix",
        meta: { rows, cols, grand },
    };
    step += 1;

    let u = Array.from({ length: rows }, () => rng() - 0.5);
    u = normalize(u);
    let v: number[] = Array.from({ length: cols }, () => 0);
    yield {
        stepNumber: step,
        entities: makeCells(centered, u, null, "u", false),
        edges: [],
        description: `Initialize the row score u from seed ${typeof task.seed === "number" ? task.seed : 11} and normalize it.`,
        codeLineNumber: 2,
        layout: "matrix",
        meta: { u: u.slice() },
    };
    step += 1;

    const Bt = transpose(centered);
    let iterations = 0;
    let previousV: number[] | null = null;
    while (iterations < maxIterations) {
        v = normalize(matVec(Bt, u));
        yield {
            stepNumber: step,
            entities: makeCells(centered, u, v, "v", false),
            edges: [],
            description: `Iteration ${iterations + 1}: set v to the normalized product B^T u.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { iteration: iterations + 1, u: u.slice(), v: v.slice() },
        };
        step += 1;

        u = normalize(matVec(centered, v));
        yield {
            stepNumber: step,
            entities: makeCells(centered, u, v, "u", false),
            edges: [],
            description: `Iteration ${iterations + 1}: set u to the normalized product B v.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { iteration: iterations + 1, u: u.slice(), v: v.slice() },
        };
        step += 1;

        let change = Infinity;
        if (previousV) {
            const diff = norm(v.map((value, i) => value - (previousV?.[i] ?? 0)));
            const flipped = norm(v.map((value, i) => value + (previousV?.[i] ?? 0)));
            change = Math.min(diff, flipped);
        }
        previousV = v.slice();
        iterations += 1;
        if (change < 1e-10) break;
    }

    yield {
        stepNumber: step,
        entities: makeCells(centered, u, v, "none", false),
        edges: [],
        description: `The vectors stabilized after ${iterations} iterations.`,
        codeLineNumber: 5,
        layout: "matrix",
        meta: { iterations },
    };
    step += 1;

    const rowGroups = u.map((value) => (value >= 0 ? 1 : 0));
    const colGroups = v.map((value) => (value >= 0 ? 1 : 0));
    yield {
        stepNumber: step,
        entities: makeCells(centered, u, v, "groups", false),
        edges: [],
        description: `Split rows by the sign of u and columns by the sign of v.`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: { rowGroups, colGroups },
    };
    step += 1;

    const sums = [0, 0, 0, 0];
    const counts = [0, 0, 0, 0];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const block = (rowGroups[r] ?? 0) * 2 + (colGroups[c] ?? 0);
            sums[block] = (sums[block] ?? 0) + (matrix[r]?.[c] ?? 0);
            counts[block] = (counts[block] ?? 0) + 1;
        }
    }
    const blockMeans = sums.map((sum, i) => (counts[i] ? sum / (counts[i] ?? 1) : 0));

    yield {
        stepNumber: step,
        entities: makeCells(centered, u, v, "groups", true),
        edges: [],
        description: `Block means (${blockMeans.map((m) => m.toFixed(2)).join(", ")}) confirm the checkerboard structure.`,
        codeLineNumber: 7,
        layout: "matrix",
        meta: {
            rowGroups,
            colGroups,
            blockMeans,
            u: u.slice(),
            v: v.slice(),
            iterations,
        },
    };
}

/** The spectral biclustering module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If rows and columns of a table belong to two hidden groups, the table looks like a checkerboard once you remove each row's and each column's average. The strongest pattern in that centered table is its leading singular vectors, and the signs of those vectors tell you which group each row and column belongs to.",
        invariants: [
            "The centered matrix has every row sum and every column sum equal to zero, up to rounding.",
            "Power iteration keeps the vectors at unit length, so only their direction changes.",
            "At convergence, u is parallel to B v and v is parallel to B^T u.",
        ],
        correctness:
            "The leading singular vectors maximize the variance captured by a rank-one approximation of the centered matrix. Power iteration converges to that pair whenever the leading singular value is strictly larger than the second. Thresholding the converged vectors at zero gives the split that best aligns rows and columns with the dominant checkerboard pattern.",
        complexityRationale:
            "Each iteration multiplies the matrix by a vector and its transpose by a vector, which touches every entry twice, so the cost is O(iterations * rows * cols). The centered copy of the matrix is the only large allocation.",
        uses: [
            "Gene expression analysis with co-regulated row and column groups",
            "Market basket data with user and product segments",
            "Exploratory analysis of any two-way table with hidden blocks",
        ],
        references: [
            "Dhillon, Mallela, and Modha, Information-Theoretic Co-clustering, 2003",
            "Kluger et al., Spectral Biclustering of Microarray Data, 2003",
        ],
        workedExample:
            "A 4-by-4 matrix that is high on the top-left and bottom-right blocks and low elsewhere centers to a checkerboard. Power iteration gives u with one sign on the first two rows and the opposite sign on the last two, and v splits the columns the same way, so the same-sign blocks have positive means.",
    },
    id: "spectral-biclustering",
    name: "Spectral Biclustering",
    category: "ml-ai",
    complexity: { time: "O(iterations * rows * cols)", space: "O(rows * cols)" },
    defaultInput: {
        matrix: [
            [4, 3, 4, 0, 1, 0],
            [3, 4, 3, 0, 0, 1],
            [4, 3, 4, 1, 0, 0],
            [0, 1, 0, 4, 3, 4],
            [0, 0, 1, 3, 4, 3],
            [1, 0, 0, 4, 3, 4],
        ],
        seed: 11,
        iterations: 30,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the data matrix",
        "center it by subtracting row and column means and adding the grand mean",
        "initialize the row score vector u from a seeded generator",
        "update v = normalize(B^T u)",
        "update u = normalize(B v)",
        "repeat until the vectors stabilize",
        "split rows and columns by the signs of u and v",
        "compute the four block means and report them",
    ],
};

export default module;
