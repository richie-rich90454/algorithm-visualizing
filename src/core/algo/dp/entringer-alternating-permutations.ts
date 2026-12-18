/**
 * entringer-alternating-permutations.ts - Entringer Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An alternating (down-up) permutation is one where
 * p[0] > p[1] < p[2] > p[3] < ... Entringer numbers E(n, k) count the
 * down-up permutations of {1, ..., n+1} that start with k+1. They fill a
 * triangle with the recurrence
 *
 *   E(n, 0) = 0,   E(n, k) = E(n, k-1) + E(n-1, n-k).
 *
 * The sum of row n is the Euler zigzag number A(n+1), the total number of
 * down-up permutations of length n+1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N²)
 *   Space: O(N²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The two cells it reads are BLUE (active) and PINK (highlight).
 *   - A finished row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every entry is a non-negative integer.
 *   - Row sums are 1, 1, 2, 5, 16, 61, ... the Euler zigzag numbers.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a (possibly ragged) number matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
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
 * The Entringer triangle generator.
 *
 * @param input `{ n }`, the largest row to fill.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const maxN = Number.isFinite(task.n)
        ? Math.max(0, Math.min(7, Math.floor(task.n as number)))
        : 5;
    const triangle: number[][] = [[1]];
    const euler: number[] = [1];
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(triangle, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map([["0,0", "sorted"]]),
        "Set up E(0,0) = 1: the empty permutation is the only one of length 0.",
        { euler: 1 },
    );

    for (let n = 1; n <= maxN; n += 1) {
        triangle.push(new Array<number>(n + 1).fill(0));
        yield frame(
            1,
            new Map([[`${n},0`, "comparing"]]),
            `Row ${n}: extend the Entringer triangle by one row.`,
            { row: n },
        );

        triangle[n]![0] = 0;
        yield frame(
            2,
            new Map([[`${n},0`, "active"]]),
            `E(${n},0) = 0: no down-up permutation starts at the smallest value.`,
            { row: n },
        );

        for (let k = 1; k <= n; k += 1) {
            const left = triangle[n]![k - 1] ?? 0;
            const above = triangle[n - 1]![n - k] ?? 0;
            triangle[n]![k] = left + above;
            yield frame(
                3,
                new Map([
                    [`${n},${k}`, "comparing"],
                    [`${n},${k - 1}`, "active"],
                    [`${n - 1},${n - k}`, "highlight"],
                ]),
                `E(${n},${k}) = E(${n},${k - 1}) + E(${n - 1},${n - k}) = ${left} + ${above} = ${triangle[n]![k]}.`,
                { row: n, col: k },
            );
        }

        const rowSum = triangle[n]!.reduce((acc, value) => acc + value, 0);
        euler.push(rowSum);
        yield frame(
            4,
            new Map(triangle[n]!.map((_, k) => [`${n},${k}`, "sorted"] as [string, EntityState])),
            `Alternating permutations of length ${n + 1}: A(${n + 1}) = ${rowSum}.`,
            { euler: rowSum },
        );
    }

    const lastRow = triangle[maxN] ?? [1];
    yield frame(
        5,
        new Map(lastRow.map((_, k) => [`${maxN},${k}`, "sorted"] as [string, EntityState])),
        `Done: Euler zigzag numbers ${euler.join(", ")}.`,
        { euler: euler[euler.length - 1] ?? 1, lastRow: [...lastRow] },
    );
}

/** The Entringer numbers module, registered with the engine. */
const module: AlgorithmModule = {
    id: "entringer-alternating-permutations",
    name: "Entringer Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(N²)", space: "O(N²)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up E[0][0] <- 1, the empty alternating permutation",
        "for n <- 1 to N: begin the next row of the Entringer triangle",
        "E[n][0] <- 0: no down-step permutation starts at the smallest value",
        "for k <- 1 to n: E[n][k] <- E[n][k-1] + E[n-1][n-k]",
        "A[n+1] <- sum of row n, the Euler zigzag number",
        "done: alternating permutation counts up to length N+1",
    ],
    education: {
        intuition:
            "Count down-up permutations by their first value. If a permutation starts with k+1, its second value is smaller, and removing the first value leaves a shorter alternating permutation on the remaining labels. The Entringer recurrence tracks how many of those shortened permutations start in each position, and its row sums are the Euler zigzag numbers.",
        invariants: [
            "E(n, k) counts down-up permutations of {1, ..., n+1} starting with k+1.",
            "Every entry is a non-negative integer.",
            "The sum of row n equals the Euler zigzag number A(n+1).",
        ],
        correctness:
            "A down-up permutation of length n+1 starting with k+1 can be classified by whether the remaining values form a down-up permutation of length n. Relabeling the values below k+1 gives E(n, k-1) cases, and the cases that start above k+1 give E(n-1, n-k). The two classes are disjoint and exhaustive, so the recurrence is exact, and induction from E(0,0)=1 fills every entry correctly.",
        complexityRationale:
            "Row n has n entries and each is computed in constant time, so the total work is the sum 1+2+...+N = O(N²). The triangle itself stores O(N²) entries.",
        uses: [
            "Counting alternating permutations and Euler zigzag numbers",
            "Combinatorial enumeration of up-down sequences",
            "Teaching optimal-substructure recurrences on permutations",
        ],
        references: [
            "Entringer, R. C., A combinatorial interpretation of the Euler and Bernoulli numbers, 1966",
            "Stanley, Enumerative Combinatorics, Volume 1, alternating permutations section",
        ],
        workedExample:
            "For N = 5 the rows are [1], [0,1], [0,1,1], [0,1,2,2], [0,2,4,5,5], [0,5,10,14,16,16]. The last row sums to 61, so there are 61 down-up permutations of length 6.",
    },
};

export default module;
