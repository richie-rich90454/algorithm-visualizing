/**
 * routh-hurwitz-stability.ts – Routh–Hurwitz Stability Criterion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A real polynomial is stable when every root has a negative real part. The
 * Routh–Hurwitz criterion decides that from the coefficients alone: arrange
 * them in two starting rows (even and odd powers), fill in the Routh table with
 * cross-product determinants, and count sign changes in the first column. The
 * number of sign changes is exactly the number of roots in the right half
 * plane, so zero sign changes means the polynomial is Hurwitz stable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) for a degree-n polynomial
 *   Space: O(n²) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current row is YELLOW (comparing).
 *   - The first column is PINK (highlight).
 *   - Rows that create a sign change are RED (error).
 *   - A stable table is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param table The Routh table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata for the matrix layout.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const values = table[row] ?? [];
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isFinite(value) ? value.toFixed(2) : "inf",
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
 * The Routh–Hurwitz generator.
 *
 * @param input `{ coefficients }` in descending degree order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[] } | null) ?? {};
    const filtered =
        Array.isArray(task.coefficients) && task.coefficients.length > 0
            ? task.coefficients.filter((value) => Number.isFinite(value))
            : [];
    const rawInput = filtered.length > 0 ? filtered.slice(0, 12) : [1, 2, 3, 4, 5];

    let step = 0;
    const frame = (
        table: number[][],
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(table, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "matrix",
        meta,
    });

    // Normalize the leading coefficient to be positive.
    let poly = [...rawInput];
    while (poly.length > 1 && poly[0] === 0) {
        poly.shift();
    }
    if ((poly[0] ?? 0) < 0) {
        poly = poly.map((value) => -value);
    }
    const degree = poly.length - 1;
    const width = Math.ceil(poly.length / 2);

    yield frame(
        [poly],
        `Read the polynomial of degree ${degree}: ${poly.map((value, i) => `${value}s^${degree - i}`).join(" + ")}.`,
        0,
        new Map(),
        { degree },
    );
    step += 1;

    // First two rows: even and odd coefficients.
    const evenRow: number[] = [];
    const oddRow: number[] = [];
    for (let i = 0; i < poly.length; i += 1) {
        if (i % 2 === 0) evenRow.push(poly[i] ?? 0);
        else oddRow.push(poly[i] ?? 0);
    }
    while (evenRow.length < width) evenRow.push(0);
    while (oddRow.length < width) oddRow.push(0);
    const table: number[][] = [evenRow, oddRow];

    const startStates = new Map<string, EntityState>();
    for (let col = 0; col < width; col += 1) {
        startStates.set(`0,${col}`, "highlight");
        startStates.set(`1,${col}`, "highlight");
    }
    yield frame(
        table,
        "The first row holds the even-power coefficients and the second the odd-power coefficients.",
        1,
        startStates,
        { rows: 2 },
    );
    step += 1;

    const epsilon = 1e-9;
    let substituted = false;
    let zeroRow = false;

    for (let row = 2; row <= degree; row += 1) {
        const above = table[row - 2] ?? [];
        const direct = table[row - 1] ?? [];
        const leading = direct[0] ?? 0;
        if (Math.abs(leading) < epsilon) {
            direct[0] = epsilon;
            substituted = true;
        }
        const pivot = direct[0] ?? epsilon;
        const nextRow: number[] = [];
        for (let col = 0; col < width; col += 1) {
            const a = above[0] ?? 0;
            const b = direct[col + 1] ?? 0;
            const c = pivot;
            const d = above[col + 1] ?? 0;
            nextRow.push((c * d - a * b) / pivot);
        }
        table.push(nextRow);
        if (nextRow.every((value) => Math.abs(value) < epsilon)) zeroRow = true;

        const rowStates = new Map<string, EntityState>();
        for (let col = 0; col < width; col += 1) {
            rowStates.set(`${row},${col}`, "comparing");
        }
        rowStates.set(`${row},0`, "highlight");
        yield frame(
            table,
            `Row ${row}: each entry is (pivot·above - above₀·direct) / pivot from the two rows above.`,
            2,
            rowStates,
            { row, pivot },
        );
        step += 1;

        const zeroPivot = Math.abs(leading) < epsilon;
        yield frame(
            table,
            zeroPivot
                ? `The leading entry was zero, so it is replaced by epsilon = 1e-9.`
                : `The leading entry ${pivot.toFixed(2)} is nonzero, so no epsilon is needed.`,
            3,
            new Map([[`${row},0`, zeroPivot ? "error" : "highlight"]]),
            { row, zeroPivot },
        );
        step += 1;
    }

    // Count sign changes in the first column.
    const firstColumn = table.map((row) => row[0] ?? 0);
    let signChanges = 0;
    let previous = firstColumn[0] ?? 0;
    const signStates = new Map<string, EntityState>();
    signStates.set("0,0", "sorted");
    for (let row = 1; row < firstColumn.length; row += 1) {
        const value = firstColumn[row] ?? 0;
        if (value === 0) {
            // A zero in the first column is treated as a small positive value.
            signStates.set(`${row},0`, "comparing");
            continue;
        }
        if (Math.sign(value) !== Math.sign(previous)) {
            signChanges += 1;
            signStates.set(`${row},0`, "error");
        } else {
            signStates.set(`${row},0`, "sorted");
        }
        previous = value;
    }
    yield frame(
        table,
        `First column: ${firstColumn.map((value) => value.toFixed(2)).join(", ")} – ${signChanges} sign change(s).`,
        4,
        signStates,
        { signChanges },
    );
    step += 1;

    const stable = signChanges === 0 && !zeroRow;
    const verdictStates = new Map<string, EntityState>();
    for (let row = 0; row < table.length; row += 1) {
        verdictStates.set(`${row},0`, stable ? "sorted" : "error");
    }
    yield frame(
        table,
        stable
            ? "Done: no sign changes, so every root has a negative real part (Hurwitz stable)."
            : zeroRow && signChanges === 0
              ? "Done: no sign changes, but a zero row means roots on the imaginary axis, so the polynomial is not Hurwitz stable."
              : `Done: ${signChanges} sign change(s), so ${signChanges} root(s) lie in the right half plane.`,
        5,
        verdictStates,
        {
            stable,
            signChanges,
            rightHalfPlane: signChanges,
            marginal: zeroRow,
            usedEpsilon: substituted,
        },
    );
}

/** The Routh–Hurwitz module, registered with the engine. */
const module: AlgorithmModule = {
    id: "routh-hurwitz-stability",
    name: "Routh–Hurwitz Stability",
    category: "math",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { coefficients: [1, 2, 3, 4, 5] },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the polynomial coefficients a0..an",
        "build the first two rows from the even and odd coefficients",
        "for each remaining row, compute entries from the two rows above",
        "if a leading entry is zero, replace it with a small epsilon",
        "count sign changes in the first column",
        "done: zero sign changes means all roots have negative real part",
    ],
    education: {
        intuition:
            "Instead of factoring a polynomial, Routh–Hurwitz asks a yes/no question about the signs of a determinant-like table. The first column acts like a summary of how the polynomial's roots are distributed across the imaginary axis: each sign change flips the count of right-half-plane roots by one. Engineers use it to tune a system without ever solving for its poles.",
        invariants: [
            "The number of sign changes in the first column equals the number of right-half-plane roots, counted with multiplicity.",
            "Multiplying a row by a positive constant does not change the sign pattern.",
            "A zero leading entry must be replaced by a small value before the next row is formed.",
        ],
        correctness:
            "The table is the Euclidean remainder sequence of the polynomial and its derivative arranged as a Sturm-like chain. Sign changes in that chain count roots in the right half plane by the argument principle. A positive leading coefficient plus no sign changes therefore means no roots with positive real part, which is Hurwitz stability.",
        complexityRationale:
            "The table has n+1 rows and about n/2 columns, and each entry is a constant-time combination of two entries above, so the work is O(n²). The table itself holds O(n²) numbers.",
        uses: [
            "Control-system design and gain tuning",
            "Checking stability of analog filters and feedback loops",
            "Classroom analysis of polynomials without root finding",
        ],
        references: [
            "Routh, A Treatise on the Stability of a Given State of Motion, 1877",
            "Hurwitz, Über die Bedingungen, unter welchen eine Gleichung nur Wurzeln mit negativen reellen Theilen besitzt, 1895",
        ],
        workedExample:
            "For s^4 + 2s^3 + 3s^2 + 4s + 5 the table starts 1, 3, 5 / 2, 4, 0. The next rows are 1, 5 / -6, 0 / 5. The first column 1, 2, 1, -6, 5 has two sign changes, so two roots lie in the right half plane and the polynomial is unstable.",
    },
};

export default module;
