/**
 * narayana-numbers.ts – Narayana Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Narayana triangle N(n, k) counts Dyck paths of semilength n with exactly
 * k peaks, balanced parentheses with k pairs of matched open-close blocks, and
 * many other structures. It has the closed form
 *   N(n, k) = C(n, k) * C(n, k-1) / n,
 * and each row sums to the Catalan number C(n). Pascal's triangle supplies
 * the binomial coefficients.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) – one cell per entry of the triangle
 *   Space: O(N^2) for Pascal's triangle and the Narayana triangle
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Cells of the completed row are BLUE (active).
 *   - The finished triangle is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - N(n, 1) = N(n, n) = 1.
 *   - The row sum is the n-th Catalan number.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build grid cells from a matrix.
 *
 * @param matrix Rows of values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(matrix: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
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

/**
 * The Narayana triangle generator.
 *
 * @param input `{ rows }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number } | null) ?? {};
    const requested = typeof task.rows === "number" ? Math.floor(task.rows) : 6;
    const rows = requested >= 1 && requested <= 10 ? requested : 6;

    const pascal: number[][] = [];
    for (let n = 0; n <= rows; n += 1) {
        const row = new Array<number>(n + 1).fill(1);
        for (let k = 1; k < n; k += 1) {
            row[k] = (pascal[n - 1]?.[k - 1] ?? 0) + (pascal[n - 1]?.[k] ?? 0);
        }
        pascal.push(row);
    }

    const triangle: number[][] = [];
    for (let n = 0; n <= rows; n += 1) {
        triangle.push(new Array<number>(n + 1).fill(0));
    }

    let step = 0;
    let lastCatalan = 0;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(triangle, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, ...extra },
    });

    yield frame(new Map(), `Pascal's triangle is ready up to row ${rows}; the Narayana triangle starts empty.`, 0);
    step += 1;

    for (let n = 1; n <= rows; n += 1) {
        yield frame(new Map(), `Fill row n = ${n}.`, 1);
        step += 1;

        let rowSum = 0;
        for (let k = 1; k <= n; k += 1) {
            yield frame(new Map([[`${n},${k}`, "comparing"]]), `Compute N(${n}, ${k}).`, 2);
            step += 1;

            const left = pascal[n]?.[k] ?? 0;
            const right = pascal[n]?.[k - 1] ?? 0;
            yield frame(
                new Map([[`${n},${k}`, "comparing"]]),
                `Read C(${n}, ${k}) = ${left} and C(${n}, ${k - 1}) = ${right}.`,
                3,
                { n, k, leftBinomial: left, rightBinomial: right },
            );
            step += 1;

            const value = (left * right) / n;
            (triangle[n] as number[])[k] = value;
            rowSum += value;
            yield frame(
                new Map([[`${n},${k}`, "sorted"]]),
                `N(${n}, ${k}) = ${left} * ${right} / ${n} = ${value}.`,
                4,
                { n, k, value },
            );
            step += 1;
        }

        lastCatalan = rowSum;
        const rowStates = new Map<string, EntityState>();
        for (let k = 1; k <= n; k += 1) {
            rowStates.set(`${n},${k}`, "active");
        }
        yield frame(
            rowStates,
            `Row ${n} sums to ${rowSum}, the Catalan number C(${n}) = ${lastCatalan}.`,
            5,
            { n, rowSum, catalan: lastCatalan },
        );
        step += 1;
    }

    const finalStates = new Map<string, EntityState>();
    for (let n = 1; n <= rows; n += 1) {
        for (let k = 1; k <= n; k += 1) {
            finalStates.set(`${n},${k}`, "sorted");
        }
    }
    yield frame(finalStates, `Narayana triangle complete through row ${rows}.`, 6);
}

/** The Narayana Numbers module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Group Dyck paths by how many peaks they have. The number with exactly k peaks is the Narayana number, and a closed form in binomial coefficients makes each entry cheap to compute once Pascal's triangle is available.",
        invariants: [
            "Pascal's triangle holds C(n, k) for every n <= rows.",
            "N(n, k) = C(n, k) C(n, k-1) / n is always an integer.",
            "The sum of row n equals the Catalan number C(n).",
        ],
        correctness:
            "A classical bijection maps Dyck paths with k peaks to pairs of nested ballot sequences, and the count of such pairs is C(n, k) C(n, k-1) / n. Summing over k counts all Dyck paths, whose total is the Catalan number, which explains the row-sum identity. Since Pascal's recurrence gives the correct binomial coefficients by induction, each computed cell is exact.",
        complexityRationale:
            "There are about N^2/2 cells, each costing constant arithmetic, so time is O(N^2). Both triangles store O(N^2) entries.",
        uses: [
            "Enumerating Dyck paths by peaks",
            "Counting noncrossing partitions by block count",
            "Teaching Catalan refinements and triangle recurrences",
        ],
        references: [
            "Narayana, Sur les treillis formés par les partitions d'un entier, 1955",
            "Stanley, Enumerative Combinatorics, Vol. 2",
            "OEIS A001263, the Narayana triangle",
        ],
        workedExample:
            "Row 4 is 1, 6, 6, 1. Its sum 14 is the fourth Catalan number, and 6 counts the Dyck paths of semilength 4 with exactly 2 peaks.",
    },
    id: "narayana-numbers",
    name: "Narayana Numbers",
    category: "math",
    complexity: { time: "O(N^2)", space: "O(N^2)" },
    defaultInput: { rows: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "build Pascal's triangle C up to row N",
        "for each row n from 1 to N",
        "for each column k from 1 to n",
        "read C(n, k) and C(n, k-1)",
        "set N(n, k) = C(n, k) * C(n, k-1) / n",
        "the row sum is the Catalan number C(n)",
        "done: the triangle holds the Narayana numbers",
    ],
};

export default module;
