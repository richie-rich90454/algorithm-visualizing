/**
 * number-of-ways-to-paint-n-3-grid.ts - Painting a Grid With Three Different Colors
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Paint every cell of an n by 3 grid with one of three colors so that cells
 * sharing an edge differ. Process the grid one column at a time. A column is a
 * 3-color pattern with adjacent cells different, and two consecutive columns
 * are compatible when they differ in every row.
 *
 *   dp[0][p] = 1
 *   dp[t][p] = sum over q compatible with p of dp[t - 1][q]
 *   answer   = sum over p of dp[n - 1][p]
 *
 * There are only 12 valid column patterns, so the transfer is a tiny matrix
 * product repeated n times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * P^2) with P = 12 patterns
 *   Space: O(n * P)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per column pattern and one column per grid column t.
 *   - The cell being computed is YELLOW (comparing).
 *   - Compatible source cells in column t - 1 are BLUE (active).
 *   - Finished entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every pattern in the table has different colors in rows 0-1 and 1-2.
 *   - Compatibility is symmetric and checked row by row.
 *   - dp[t][p] counts valid paintings of the first t + 1 columns ending in p.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MODULUS = 1_000_000_007;

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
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
 * Column profile DP for valid three-color paintings.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Math.max(1, Math.min(10, Math.floor(Number(task.n ?? 4)) || 4));
    const patterns: number[][] = [];
    for (let top = 0; top < 3; top += 1) {
        for (let middle = 0; middle < 3; middle += 1) {
            for (let bottom = 0; bottom < 3; bottom += 1) {
                if (top !== middle && middle !== bottom) patterns.push([top, middle, bottom]);
            }
        }
    }
    const P = patterns.length;
    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(P).fill(-1));
    let step = 0;

    const compatible = (a: number[], b: number[]): boolean =>
        a.every((color, row) => color !== b[row]);

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const matrix: Array<Array<number | string>> = [
            ["pattern", ...Array.from({ length: n }, (_, t) => `t${t}`)],
        ];
        for (let p = 0; p < P; p += 1) {
            const row: Array<number | string> = [(patterns[p] ?? []).join("")];
            for (let t = 0; t < n; t += 1) {
                const value = dp[t]?.[p] ?? -1;
                row.push(value < 0 ? "\u00b7" : value);
            }
            matrix.push(row);
        }
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, patterns: P, ...meta },
        };
    };

    yield frame(
        0,
        new Map(),
        `Enumerate the ${P} column patterns of 3 colors with adjacent cells different.`,
    );

    for (let p = 0; p < P; p += 1) dp[0]![p] = 1;
    yield frame(
        1,
        new Map(Array.from({ length: P }, (_, p) => [`${p + 1},1`, "sorted"] as [string, EntityState])),
        `Seed the first column: every pattern has exactly one painting.`,
    );

    yield frame(
        5,
        new Map([[`1,1`, "active"]]),
        `Two columns are compatible when they differ in every row; check row by row.`,
    );

    for (let t = 1; t < n; t += 1) {
        yield frame(
            2,
            new Map(Array.from({ length: P }, (_, p) => [`${p + 1},${t + 1}`, "active"] as [string, EntityState])),
            `Fill column t = ${t} from column ${t - 1}.`,
            { t },
        );
        for (let p = 0; p < P; p += 1) {
            yield frame(
                3,
                new Map([[`${p + 1},${t + 1}`, "comparing"]]),
                `Compute the paintings ending in pattern ${(patterns[p] ?? []).join("")}.`,
                { t, pattern: p },
            );
            let total = 0;
            const sources = new Map<string, EntityState>([[`${p + 1},${t + 1}`, "comparing"]]);
            for (let q = 0; q < P; q += 1) {
                if (compatible(patterns[p] ?? [], patterns[q] ?? [])) {
                    total += dp[t - 1]?.[q] ?? 0;
                    sources.set(`${q + 1},${t}`, "active");
                }
            }
            dp[t]![p] = total % MODULUS;
            yield frame(
                4,
                sources,
                `Sum the ${total} compatible paintings from column ${t - 1}: dp[${t}][${p}] = ${dp[t]?.[p] ?? 0}.`,
                { t, pattern: p, value: dp[t]?.[p] ?? 0 },
            );
        }
    }

    const answer = (dp[n - 1] ?? []).reduce((sum, value) => sum + Math.max(0, value), 0) % MODULUS;
    yield frame(
        6,
        new Map(Array.from({ length: P }, (_, p) => [`${p + 1},${n}`, "sorted"] as [string, EntityState])),
        `Done: the ${n} by 3 grid has ${answer} valid paintings.`,
        { answer },
    );
}

/** The three-color grid painting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "number-of-ways-to-paint-n-3-grid",
    name: "Painting a Grid With Three Different Colors",
    category: "dynamic-programming",
    complexity: { time: "O(n * P^2)", space: "O(n * P)" },
    defaultInput: { n: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "patterns <- every 3-color column with adjacent cells different",
        "dp[0][p] <- 1 for every pattern p",
        "for t <- 1 to n - 1:",
        "for each pattern p:",
        "dp[t][p] <- sum of dp[t-1][q] over patterns q compatible with p",
        "q is compatible with p when q[r] != p[r] for every row r",
        "done: sum of dp[n-1][p] over p, modulo 1,000,000,007",
    ],
    education: {
        intuition:
            "A full painting is a sequence of columns, and the only constraint between neighboring columns is row-by-row color difference. Once a column pattern is fixed, the rest of the painting depends only on that pattern, so the count for each pattern is a small state that can be carried forward. Twelve states make the transfer cheap.",
        invariants: [
            "Every listed pattern differs from itself in no row, and adjacent rows inside a pattern differ.",
            "dp[t][p] counts paintings of columns 0 through t whose last column is pattern p.",
            "Two columns are joined only when every row changes color.",
        ],
        correctness:
            "Any valid painting of t + 1 columns has a valid painting of the first t columns ending in some pattern q, and its last column p must be compatible with q. Conversely appending a compatible p to any painting ending in q is valid, because the only new edges are between columns t and t + 1 and inside p, both checked. Thus the sum recurrence counts each painting exactly once, and induction on t gives the final total.",
        complexityRationale:
            "There are P = 12 patterns, n columns, and each pair (p, q) is checked once per column, so the work is O(n * P^2) with a small constant. The table stores n * P entries.",
        uses: [
            "Counting proper colorings of grid graphs",
            "Transfer-matrix methods in statistical mechanics",
            "Profile DP for narrow-width boards",
        ],
        references: [
            "Baxter, Exactly Solved Models in Statistical Mechanics, Academic Press, 1982",
            "LeetCode problem 1411, Number of Ways to Paint N x 3 Grid",
        ],
        workedExample:
            "For n = 1 there are 12 valid columns. For n = 2, each of the 12 patterns has a fixed number of compatible followers, and summing gives 54. Continuing the transfer gives 246 for n = 3 and 1122 for n = 4.",
    },
};

export default module;
