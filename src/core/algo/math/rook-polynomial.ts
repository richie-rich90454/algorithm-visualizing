/**
 * rook-polynomial.ts – Rook Polynomial by Mask DP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a board with some forbidden cells, the rook number r[k] counts the ways
 * to place k non-attacking rooks, and the rook polynomial is
 * R(x) = r[0] + r[1] x + ... . Processing one row at a time, a bitmask records
 * which columns are already occupied, so each allowed cell either extends a
 * placement or is skipped. This is the standard inclusion-exclusion engine
 * behind derangement counts and the matching polynomial of a bipartite graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows · 2^cols · cols)
 *   Space: O(2^cols)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Forbidden cells are RED (error).
 *   - The current row is YELLOW (comparing) and the chosen cell is the pivot.
 *   - Columns already occupied by the mask are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - r[0] is always 1 (the empty placement).
 *   - r[k] is 0 once k exceeds the smaller board dimension.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of set bits in a small mask. */
function popcount(mask: number): number {
    let value = mask;
    let total = 0;
    while (value > 0) {
        total += value & 1;
        value >>= 1;
    }
    return total;
}

/** Read and clamp the board description. */
function readInput(input: unknown): { rows: number; cols: number; forbidden: Set<string> } {
    const task = (input as { rows?: number; cols?: number; forbidden?: Array<[number, number]> } | null) ?? {};
    const rows = Math.max(1, Math.min(6, Number.isInteger(task.rows) ? (task.rows as number) : 4));
    const cols = Math.max(1, Math.min(8, Number.isInteger(task.cols) ? (task.cols as number) : 4));
    const forbidden = new Set<string>();
    if (Array.isArray(task.forbidden)) {
        for (const pair of task.forbidden) {
            if (Array.isArray(pair) && Number.isInteger(pair[0]) && Number.isInteger(pair[1]) && pair[0] >= 0 && pair[0] < rows && pair[1] >= 0 && pair[1] < cols) {
                forbidden.add(`${pair[0]},${pair[1]}`);
            }
        }
    } else {
        for (const [r, c] of [[0, 0], [1, 2], [3, 1]] as Array<[number, number]>) {
            if (r < rows && c < cols) forbidden.add(`${r},${c}`);
        }
    }
    return { rows, cols, forbidden };
}

/**
 * The rook-polynomial generator.
 *
 * @param input `{ rows, cols, forbidden }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { rows, cols, forbidden } = readInput(input);
    const size = 1 << cols;
    let dp = new Array<number>(size).fill(0);
    dp[0] = 1;

    let step = 0;
    let currentRow = -1;
    let currentMask = 0;
    let pivotCol = -1;

    const frame = (description: string, line: number, extra: Record<string, number | string | boolean> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const blocked = forbidden.has(`${row},${col}`);
                let state: EntityState = "idle";
                if (blocked) state = "error";
                else if (row === currentRow) {
                    if (col === pivotCol) state = "pivot";
                    else if ((currentMask & (1 << col)) !== 0) state = "active";
                    else state = "comparing";
                }
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: blocked ? "×" : "",
                    value: blocked ? 0 : 1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, forbidden: blocked },
                });
            }
        }
        const rookNumbers: number[] = new Array(Math.min(rows, cols) + 1).fill(0);
        for (let mask = 0; mask < size; mask += 1) {
            const count = popcount(mask);
            if (count < rookNumbers.length) rookNumbers[count] = (rookNumbers[count] ?? 0) + (dp[mask] ?? 0);
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rookNumbers,
                rookPolynomial: rookNumbers.map((value, k) => `${value}x^${k}`).join(" + "),
                mask: currentMask,
                row: currentRow,
                ...extra,
            },
        };
    };

    yield frame("Read the board: every non-forbidden cell may hold a rook.", 0);
    step += 1;
    yield frame("Start with dp[empty mask] = 1.", 1);
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        currentRow = row;
        currentMask = 0;
        pivotCol = -1;
        yield frame(`Process row ${row}.`, 2);
        step += 1;

        const next = new Array<number>(size).fill(0);
        for (let mask = 0; mask < size; mask += 1) {
            const ways = dp[mask] ?? 0;
            if (ways === 0) continue;
            currentMask = mask;
            pivotCol = -1;
            yield frame(`Mask ${mask} holds ${ways} placement(s); carry them over if this row stays empty.`, 3);
            step += 1;
            next[mask] = (next[mask] ?? 0) + ways;

            for (let col = 0; col < cols; col += 1) {
                if ((mask & (1 << col)) !== 0 || forbidden.has(`${row},${col}`)) continue;
                pivotCol = col;
                next[mask | (1 << col)] = (next[mask | (1 << col)] ?? 0) + ways;
                yield frame(`Place a rook at (${row}, ${col}): dp[${mask | (1 << col)}] += ${ways}.`, 4);
                step += 1;
            }
        }
        dp = next;
    }

    currentRow = -1;
    currentMask = 0;
    pivotCol = -1;
    const final = frame("Done: the coefficients are the rook numbers.", 5, { complete: true });
    yield {
        ...final,
        entities: final.entities.map((entity) => (entity.state === "error" ? entity : { ...entity, state: "sorted" as EntityState })),
    };
}

/** The Rook Polynomial module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sweep the board row by row and remember only which columns are taken. A bitmask is enough because two placements that used the same columns behave identically in every later row. Each allowed cell either adds a rook to the mask or is ignored.",
        invariants: [
            "dp[mask] counts placements in the processed rows that use exactly the columns in mask.",
            "No two rooks share a row, because at most one is placed per row.",
            "No two rooks share a column, because a column bit is set at most once.",
        ],
        correctness:
            "After each row, dp is exactly the distribution of placements by used-column set: the recurrence adds the empty choice and every allowed cell not already used. Summing dp over masks of size k therefore counts every k-rook placement exactly once, which is the definition of r[k].",
        complexityRationale:
            "There are 2^cols masks and each row scans every mask and every column, giving O(rows · 2^cols · cols) time. Only two arrays of 2^cols entries are alive at once.",
        uses: [
            "Counting derangements and other restricted permutations",
            "Computing matching polynomials of bipartite graphs",
            "Inclusion-exclusion over forbidden positions",
        ],
        references: [
            "Riordan, An Introduction to Combinatorial Analysis",
            "Stanley, Enumerative Combinatorics, Vol. 1, rook polynomial section",
        ],
        workedExample:
            "On a full 3x3 board, r[0] = 1, r[1] = 9, r[2] = 18, and r[3] = 6, so R(x) = 1 + 9x + 18x² + 6x³.",
    },
    id: "rook-polynomial",
    name: "Rook Polynomial",
    category: "math",
    complexity: { time: "O(rows·2^cols·cols)", space: "O(2^cols)" },
    defaultInput: { rows: 4, cols: 4, forbidden: [[0, 0], [1, 2], [3, 1]] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the board; forbidden cells cannot hold a rook",
        "dp[empty mask] = 1, every other mask 0",
        "for each row",
        "for each used-column mask with a nonzero count",
        "place a rook in any allowed column not yet used, or skip the row",
        "done: r[k] is the sum of dp over masks with k columns",
    ],
};

export default module;
