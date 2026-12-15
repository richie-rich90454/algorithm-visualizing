/**
 * permanent-glynn-formula.ts - Glynn's Formula for the Permanent
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The permanent of an n by n matrix is the sum of a_1,pi(1) ... a_n,pi(n)
 * over all permutations, the same as the determinant but without the sign.
 * Expanding naively costs n! terms. Glynn's formula rewrites it as an
 * inclusion-exclusion over column subsets:
 *
 *   per(A) = (-1)^n sum_{S subset of columns} (-1)^|S| prod_i sum_{j in S} a_ij
 *
 * There are 2^n subsets, and each one costs O(n^2), so the permanent is
 * computed in O(n^2 2^n) instead of O(n!). The inner product over rows is the
 * DP table: each subset reuses the row sums of the subset before it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 2^n)
 *   Space: O(n) for the row sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row i of the grid holds row i of the matrix.
 *   - Columns in the current subset S are YELLOW (comparing).
 *   - The row sums, the product, and the signed total fill the lower rows.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For a 0-1 matrix the permanent counts perfect matchings.
 *   - The permanent is unchanged by permuting rows or columns.
 *   - The formula uses only additions and multiplications, so it is exact
 *     for integer matrices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_MATRIX = [
    [1, 2, 0],
    [0, 1, 3],
    [2, 0, 1],
];

function sanitize(raw: unknown): number[][] {
    if (!Array.isArray(raw)) return DEFAULT_MATRIX;
    const rows = raw
        .filter((row): row is number[] => Array.isArray(row) && row.length > 0 && row.every((v) => Number.isFinite(v)))
        .slice(0, 5)
        .map((row) => row.slice(0, 5));
    if (rows.length === 0) return DEFAULT_MATRIX;
    const n = rows.length;
    return rows.map((row) => Array.from({ length: n }, (_, j) => row[j] ?? 0));
}

function cell(row: number, col: number, label: string, state: EntityState, value: number): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * The Glynn permanent generator.
 *
 * @param input `{ matrix }` - a square numeric matrix of size at most 5.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][] } | null) ?? {};
    const matrix = sanitize(task.matrix);
    const n = matrix.length;
    if (n === 0) return;

    const rowSums = new Array<number>(n).fill(0);
    let product = 0;
    let total = 0;
    let mask = 0;
    let step = 0;

    const frame = (line: number, description: string, meta: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const included = (mask & (1 << j)) !== 0;
                entities.push(cell(i, j, String(matrix[i]?.[j] ?? 0), included ? "comparing" : "idle", matrix[i]?.[j] ?? 0));
            }
            entities.push(cell(n, i, line >= 2 ? String(rowSums[i] ?? 0) : "\u00b7", line === 2 ? "comparing" : "idle", rowSums[i] ?? 0));
        }
        entities.push(cell(n + 1, 0, line >= 3 ? String(product) : "\u00b7", line === 3 ? "active" : "idle", product));
        entities.push(cell(n + 1, 1, line >= 4 ? String(total) : "\u00b7", line === 4 ? "sorted" : "idle", total));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(0, `Permanent of a ${n} by ${n} matrix by inclusion-exclusion over ${2 ** n} column subsets.`, {
        n,
        subsets: 2 ** n,
    });

    for (mask = 0; mask < 2 ** n; mask += 1) {
        const size = mask.toString(2).split("").filter((bit) => bit === "1").length;
        const columns = Array.from({ length: n }, (_, j) => j).filter((j) => (mask & (1 << j)) !== 0);
        yield frame(1, `Subset S = {${columns.join(", ")}} with ${size} columns.`, {
            mask,
            size,
            columns,
        });

        for (let i = 0; i < n; i += 1) {
            rowSums[i] = columns.reduce((sum, j) => sum + (matrix[i]?.[j] ?? 0), 0);
        }
        yield frame(2, `Row sums over S: ${rowSums.join(", ")}.`, { mask, rowSums: [...rowSums] });

        product = rowSums.reduce((acc, value) => acc * value, 1);
        yield frame(3, `Product of the row sums is ${product}.`, { mask, product });

        const sign = size % 2 === 0 ? 1 : -1;
        total += sign * product;
        yield frame(4, `Add (-1)^${size} * ${product} = ${sign * product}; running total ${total}.`, {
            mask,
            sign,
            product,
            total,
        });
    }

    const permanent = (n % 2 === 0 ? 1 : -1) * total;
    yield frame(5, `Done: permanent = (-1)^${n} * ${total} = ${permanent}.`, {
        answer: permanent,
        total,
        n,
    });
}

const module: AlgorithmModule = {
    id: "permanent-glynn-formula",
    name: "Permanent (Glynn)",
    category: "dynamic-programming",
    complexity: { time: "O(n^2 2^n)", space: "O(n)" },
    defaultInput: { matrix: DEFAULT_MATRIX },
    visualType: "grid",
    run,
    pseudocode: [
        "given an n by n matrix A",
        "for every subset S of the columns (2^n of them)",
        "rowSum[i] <- sum of A[i][j] over j in S",
        "product <- product of the rowSum values",
        "signedTotal <- signedTotal + (-1)^|S| * product",
        "done: permanent <- (-1)^n * signedTotal",
    ],
    education: {
        intuition:
            "The permanent counts weighted permutations, but its defining sum has n! terms. Inclusion-exclusion trades that for 2^n subsets: for a fixed set S of allowed columns, the product of row sums counts every way to pick one allowed column per row, including repeated columns. Alternating signs cancel exactly the choices that repeat a column, leaving only the permutations.",
        invariants: [
            "The row sum for row i is the sum of the entries of row i in S.",
            "The signed total after processing a subset is the partial inclusion-exclusion sum.",
            "The final permanent is an integer whenever the matrix is integral.",
        ],
        correctness:
            "Expand the product of row sums as a sum over functions g from rows to S of prod_i a_i,g(i). Each function is counted once per subset S containing its image. Summing over S with sign (-1)^|S| leaves, for a function whose image has size m, the factor sum over supersets of the image of (-1)^|S|, which is zero unless m = n. So only functions that are bijections survive, each with weight prod_i a_i,g(i), which is exactly the permanent up to the overall sign (-1)^n.",
        complexityRationale:
            "There are 2^n subsets, and for each one the n row sums each add at most n entries, followed by n multiplications. That is O(n^2 2^n) time. Only the n row sums and a few scalars are stored, so space is O(n).",
        uses: [
            "Counting perfect matchings in bipartite graphs",
            "Evaluating the partition function of dimer models",
            "Quantum amplitude computations where permanents are #P-hard in general",
            "A worked example of inclusion-exclusion over subsets",
        ],
        references: [
            "Glynn, D. G., 'The permanent of a square matrix', European Journal of Combinatorics 31(7), 2010",
            "Ryser, H. J., Combinatorial Mathematics, Carus Mathematical Monographs 14, 1963",
            "Valiant, L. G., 'The complexity of computing the permanent', Theoretical Computer Science 8(2), 1979",
        ],
        workedExample:
            "For the 2 by 2 matrix [[a, b], [c, d]] the subsets contribute: empty 0, {1} -(a)(c), {2} -(b)(d), {1,2} +(a+b)(c+d). The signed total is ad + bc, and multiplying by (-1)^2 leaves ad + bc, the permanent. For [[1,2],[3,4]] this is 1*4 + 2*3 = 10.",
    },
};

export default module;
