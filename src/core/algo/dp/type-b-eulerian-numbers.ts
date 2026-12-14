/**
 * type-b-eulerian-numbers.ts - Eulerian Numbers of Type B
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts signed permutations of {1, ..., n} by their number of descents.
 * A signed permutation lists each value once with a sign, and a descent is a
 * position where a larger signed value is followed by a smaller one, with a
 * leading 0 before the first entry.
 *
 * The triangle obeys
 *
 *   B(n, k) = (2k + 1) B(n-1, k) + (2n - 2k + 1) B(n-1, k-1)
 *
 * with B(0, 0) = 1 and B(n, k) = 0 outside 0 <= k <= n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row n, column k holds B(n, k).
 *   - The cell being filled is YELLOW (active).
 *   - Its two parents in row n-1 are CYAN (comparing).
 *   - Filled entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row n sums to 2^n * n!, the number of signed permutations.
 *   - Row n is symmetric: B(n, k) = B(n, n-k).
 *   - B(n, 0) = B(n, n) = 1.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(lo, Math.min(hi, parsed));
}

function cells(
    table: Array<Array<number | undefined>>,
    activeRow: number,
    activeCol: number,
): VisualEntity[] {
    const out: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const line = table[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            const state: EntityState =
                row === activeRow && col === activeCol
                    ? "active"
                    : row === activeRow - 1 && (col === activeCol || col === activeCol - 1)
                      ? "comparing"
                      : row < activeRow || (row === activeRow && col < activeCol)
                        ? "sorted"
                        : "idle";
            out.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = clampInt(task.n, 4, 1, 8);
    const table: Array<Array<number | undefined>> = Array.from({ length: n + 1 }, (_, row) =>
        new Array<number | undefined>(row + 1).fill(undefined),
    );
    let step = 0;
    const frame = (
        line: number,
        description: string,
        activeRow: number,
        activeCol: number,
        meta: Record<string, number | number[] | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(table, activeRow, activeCol),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, rows: n + 1, cols: n + 1, ...meta },
    });

    const first = table[0];
    if (first) first[0] = 1;
    yield frame(0, "Row 0: the empty signed permutation has no descents, so B(0,0) = 1.", 0, 0);

    for (let row = 1; row <= n; row += 1) {
        yield frame(
            1,
            `Extend the triangle to signed permutations of size ${row}.`,
            row,
            0,
        );
        for (let col = 0; col <= row; col += 1) {
            yield frame(
                2,
                `Compute B(${row}, ${col}) from the two entries above it.`,
                row,
                col,
            );
            const above = table[row - 1]?.[col] ?? 0;
            const left = table[row - 1]?.[col - 1] ?? 0;
            const leftTerm = (2 * col + 1) * above;
            yield frame(
                3,
                `Left term: (2*${col}+1) * ${above} = ${leftTerm}.`,
                row,
                col,
                { above, leftTerm },
            );
            const rightTerm = (2 * row - 2 * col + 1) * left;
            yield frame(
                4,
                `Right term: (2*${row}-2*${col}+1) * ${left} = ${rightTerm}.`,
                row,
                col,
                { left, rightTerm },
            );
            const line = table[row];
            if (line) line[col] = leftTerm + rightTerm;
            yield frame(
                5,
                `B(${row}, ${col}) = ${leftTerm} + ${rightTerm} = ${leftTerm + rightTerm}.`,
                row,
                col,
                { value: leftTerm + rightTerm },
            );
        }
    }

    const lastRow = table[n] ?? [];
    const rowValues = lastRow.map((value) => value ?? 0);
    const total = rowValues.reduce((sum, value) => sum + value, 0);
    yield frame(
        6,
        `Row ${n} counts signed permutations by descents; the entries sum to 2^${n} * ${n}! = ${total}.`,
        n,
        n,
        { row: rowValues, total },
    );
}

const module: AlgorithmModule = {
    id: "type-b-eulerian-numbers",
    name: "Eulerian Numbers of Type B",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the seed B(0,0) <- 1",
        "for each row n from 1 to N",
        "for each descent count k from 0 to n",
        "left <- (2k+1) * B(n-1,k)",
        "right <- (2n-2k+1) * B(n-1,k-1)",
        "B(n,k) <- left + right",
        "report row N, counting signed permutations by descents",
    ],
    education: {
        intuition:
            "A signed permutation is an ordinary permutation where every entry also carries a sign. Building one of size n from one of size n-1 inserts the new largest value, and the number of ways the descent count can stay or grow depends on where it lands. The multipliers 2k+1 and 2n-2k+1 count those placements, which is why the recurrence has a different shape from the ordinary Eulerian triangle.",
        invariants: [
            "Every entry B(n,k) is a non-negative integer.",
            "Row n sums to 2^n * n!, the size of the signed symmetric group.",
            "Row n is palindromic: B(n,k) = B(n,n-k).",
        ],
        correctness:
            "Take a signed permutation of size n-1 with k descents and insert the new value n (with either sign) into one of its gaps. The value is larger than everything already present, so only the gaps next to a descent can change the count. Careful counting of the 2k+1 positions that keep k descents and the 2n-2k+1 positions that create a new descent gives the recurrence. Summing over all predecessors counts every signed permutation exactly once, so induction on n proves the triangle.",
        complexityRationale:
            "Row n has n+1 entries and each uses two multiplications and one addition, so the total work is the sum of 1 through n+1, which is O(n^2). Keeping the whole triangle for display costs O(n^2) space; keeping only the previous row would reduce it to O(n).",
        uses: [
            "Enumerating descents in signed permutations and hyperoctahedral groups",
            "Computing h-vectors of type B associahedra and related polytopes",
            "Warming up to Eulerian polynomials and their generalizations",
        ],
        references: [
            "Petersen, T. Kyle, Eulerian Numbers, Birkhauser, 2015",
            "Brenti, Francesco, 'q-Eulerian polynomials arising from Coxeter groups', European Journal of Combinatorics, 1994",
            "OEIS A060187, Eulerian numbers of type B",
        ],
        workedExample:
            "For n = 2 the signed permutations of {1,2} are 12, 1(-2), (-1)2, (-1)(-2), 21, 2(-1), (-2)1, and (-2)(-1). Counting descents with a leading 0 gives one with none, six with one, and one with two, so row 2 is 1, 6, 1 and sums to 8 = 2^2 * 2!.",
    },
};

export default module;
