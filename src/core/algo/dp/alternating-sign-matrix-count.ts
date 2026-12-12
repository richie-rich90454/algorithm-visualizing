/**
 * alternating-sign-matrix-count.ts – Counting Alternating Sign Matrices
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An alternating sign matrix (ASM) is a square matrix of 0s, 1s, and -1s whose
 * rows and columns each sum to 1 and whose nonzero entries alternate sign
 * starting and ending with +1. ASMs of order n are equinumerous with
 * monotone triangles: rows of lengths 1..n, each strictly increasing, where a
 * row sits between the two rows around it:
 *
 *   cur[j] ≤ prev[j] ≤ cur[j+1]   for every j
 *
 * The DP builds the triangle from the bottom row [1..n] upward, accumulating
 * the number of ways to reach each row. Its final total is the ASM count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·4^n) worst case over all row pairs
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are levels of the triangle, from level n at the top to level 1.
 *   - A column is one candidate row (a bitmask), and its cell holds the count.
 *   - The current row is YELLOW (comparing), candidates are BLUE (active),
 *     and a valid transfer is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The counts are 1, 2, 7, 42, 429, 7436, ... for n = 1, 2, 3, ...
 *   - Every transfer moves one level down, so the DP is acyclic.
 *   - A row is a strictly increasing subset, stored as an n-bit mask.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of set bits in a mask. */
function popcount(mask: number): number {
    let bits = 0;
    let rest = mask;
    while (rest !== 0) {
        bits += rest & 1;
        rest >>= 1;
    }
    return bits;
}

/** The sorted elements of a mask, using positions 1..n. */
function elements(mask: number, n: number): number[] {
    const result: number[] = [];
    for (let position = 1; position <= n; position += 1) {
        if ((mask & (1 << (position - 1))) !== 0) {
            result.push(position);
        }
    }
    return result;
}

/** Render a mask as a bracketed row such as [1, 2, 3]. */
function formatRow(mask: number, n: number): string {
    return `[${elements(mask, n).join(", ")}]`;
}

/** A row prev of length i is legal above cur of length i+1 when interleaved. */
function isValid(prev: number, cur: number, n: number): boolean {
    const above = elements(prev, n);
    const below = elements(cur, n);
    for (let j = 0; j < above.length; j += 1) {
        const value = above[j] ?? 0;
        if (value < (below[j] ?? 0) || value > (below[j + 1] ?? n + 1)) {
            return false;
        }
    }
    return true;
}

/** Build cell entities for the display table. */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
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

/** The ASM-counting generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = typeof task.n === "number" ? Math.floor(task.n) : 5;
    const n = Math.max(1, Math.min(7, raw));

    const masksByLevel: number[][] = Array.from({ length: n + 1 }, () => []);
    for (let mask = 0; mask < 1 << n; mask += 1) {
        masksByLevel[popcount(mask)]?.push(mask);
    }
    const indexOfMask: Array<Map<number, number>> = masksByLevel.map((masks) =>
        new Map(masks.map((mask, index) => [mask, index])),
    );

    const dp: Array<Map<number, number>> = Array.from(
        { length: n + 1 },
        () => new Map<number, number>(),
    );
    dp[n]?.set((1 << n) - 1, 1);

    let step = 0;
    const emit = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const matrix: number[][] = [];
        for (let level = n; level >= 1; level -= 1) {
            matrix.push(masksByLevel[level]!.map((mask) => dp[level]?.get(mask) ?? 0));
        }
        const total = masksByLevel[1]!.reduce(
            (sum, mask) => sum + (dp[1]?.get(mask) ?? 0),
            0,
        );
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, total, ...extra },
        };
    };

    const cellKey = (level: number, mask: number): string =>
        `${n - level},${indexOfMask[level]?.get(mask) ?? 0}`;

    yield emit(
        0,
        `Bottom row starts as ${formatRow((1 << n) - 1, n)} with count 1.`,
        new Map<string, EntityState>([[cellKey(n, (1 << n) - 1), "sorted"]]),
    );

    for (let level = n - 1; level >= 1; level -= 1) {
        yield emit(1, `Build level ${level} from level ${level + 1}.`);
        for (const cur of masksByLevel[level + 1] ?? []) {
            const curCount = dp[level + 1]?.get(cur) ?? 0;
            if (curCount === 0) {
                continue;
            }
            yield emit(
                2,
                `Current row ${formatRow(cur, n)} has ${curCount} way(s) below it.`,
                new Map<string, EntityState>([[cellKey(level + 1, cur), "comparing"]]),
            );
            yield emit(3, `Try every ${level}-entry row as the row above.`);
            for (const prev of masksByLevel[level] ?? []) {
                const ok = isValid(prev, cur, n);
                yield emit(
                    4,
                    ok
                        ? `Candidate ${formatRow(prev, n)} interleaves correctly with ${formatRow(cur, n)}.`
                        : `Candidate ${formatRow(prev, n)} violates cur[j] ≤ prev[j] ≤ cur[j+1].`,
                    new Map<string, EntityState>([
                        [cellKey(level + 1, cur), "comparing"],
                        [cellKey(level, prev), ok ? "highlight" : "active"],
                    ]),
                );
                if (ok) {
                    dp[level]?.set(prev, (dp[level]?.get(prev) ?? 0) + curCount);
                    yield emit(
                        5,
                        `Add ${curCount} to ${formatRow(prev, n)}: now ${dp[level]?.get(prev) ?? 0}.`,
                        new Map<string, EntityState>([
                            [cellKey(level, prev), "sorted"],
                            [cellKey(level + 1, cur), "active"],
                        ]),
                    );
                }
            }
        }
        yield emit(6, `All counts at level ${level} are final.`);
    }

    const answer = masksByLevel[1]!.reduce(
        (sum, mask) => sum + (dp[1]?.get(mask) ?? 0),
        0,
    );
    yield emit(
        7,
        `There are ${answer} alternating sign matrices of order ${n}.`,
        new Map<string, EntityState>([[`${n - 1},0`, "sorted"]]),
        { answer },
    );
}

const module: AlgorithmModule = {
    id: "alternating-sign-matrix-count",
    name: "Count Alternating Sign Matrices",
    category: "dynamic-programming",
    complexity: { time: "O(n·4^n)", space: "O(2^n)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the bottom row [1..n] and one way to reach it",
        "for level i from n-1 down to 1",
        "for every current row cur of length i+1 with a nonzero count",
        "for every candidate row prev of length i",
        "check cur[j] <= prev[j] <= cur[j+1] for every j",
        "if valid: dp[i][prev] <- dp[i][prev] + dp[i+1][cur]",
        "after all candidates are tried, the counts at level i are final",
        "answer <- sum of dp[1] over all one-entry rows",
    ],
    education: {
        intuition:
            "Alternating sign matrices look like signed permutation matrices with extra cancellation, and they are counted by a different object that is easier to build: monotone triangles. Each row of the triangle is a strictly increasing list, and the next row down must interleave with it, one value in each gap. Building from the bottom row upward turns the count into a layered DP over rows.",
        invariants: [
            "dp[level][mask] counts monotone triangles whose rows from n down to level are fixed and whose level row is mask.",
            "Every stored row is strictly increasing and has exactly level entries.",
            "A transfer is allowed only when cur[j] <= prev[j] <= cur[j+1] for every position j.",
        ],
        correctness:
            "The bijection between ASMs and monotone triangles is a classical result: the partial sums of the rows of an ASM produce the rows of the triangle, and the interleaving condition is exactly the alternating-sign condition. The DP enumerates every monotone triangle exactly once by choosing its rows bottom-up, and each choice is weighted by the number of ways to complete the rows below it. Summing over the single-entry top row therefore counts every ASM exactly once.",
        complexityRationale:
            "Level i has at most C(n, i) rows, and each pair of consecutive levels is examined once, so the work is bounded by the sum over i of C(n,i)·C(n,i-1), which is O(n·4^n) and tiny for the default n = 5. Counts live in one map per level, O(2^n) entries.",
        uses: [
            "Enumerative combinatorics of signed matrices",
            "A compact model for statistical-mechanics six-vertex configurations",
            "Teaching the monotone-triangle bijection"
        ],
        references: [
            "Zeilberger, Proof of the Alternating Sign Matrix Conjecture, Electronic Journal of Combinatorics, 1996",
            "Bressoud, Proofs and Confirmations: The Story of the Alternating Sign Matrix Conjecture, Cambridge University Press, 1999"
        ],
        workedExample:
            "For n = 3 the bottom row is [1,2,3]. The middle row may be [1,2], [1,3], or [2,3]. Above [1,2] the top row may be 1 or 2; above [1,3] it may be 1, 2, or 3; above [2,3] it may be 2 or 3. The total is 2+3+2 = 7, matching the seven ASMs of order 3.",
    },
};

export default module;
