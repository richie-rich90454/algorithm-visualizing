/**
 * tallest-billboard.ts – Tallest Billboard (difference knapsack)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given rods of integer lengths, weld some onto the left support, some onto the
 * right support, and discard the rest so both supports reach the SAME height.
 * The billboard height is that common height, and we want it as tall as
 * possible.
 *
 * The trick is to index states by the signed difference d = left - right and
 * store the best TOTAL height left + right reachable with that difference:
 *
 *   dp[d] = max over placements of (left + right)
 *
 * For each rod h we may skip it, add it to the left (d -> d + h), or add it to
 * the right (d -> d - h); the total grows by h either way. Because a valid
 * billboard has d = 0 and left = right, the answer is dp[0] / 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · S) where S is the sum of the rod lengths
 *   Space: O(S) for a rolling array (the visualization keeps every row)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are rods processed, columns are differences d + S.
 *   - The cell just updated is YELLOW (comparing).
 *   - The state it was read from is PINK (highlight).
 *   - The d = 0 column of the final row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only even values can ever sit in dp[0], since it equals 2·height.
 *   - The state space is the classic "meet in the middle of a signed sum"
 *     trick shared by partition-style problems.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table (negative entries mean unreachable).
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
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
                label: value < 0 ? "·" : String(value),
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
 * The Tallest Billboard generator.
 *
 * @param input `{ rods }` – rod lengths.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rods?: number[] } | null) ?? {};
    const rods = (Array.isArray(task.rods) ? task.rods : [3, 4, 5, 6])
        .slice(0, 10)
        .map((h) => (Number.isFinite(h) ? Math.max(0, Math.min(10, Math.floor(h))) : 0));
    const n = rods.length;
    const total = rods.reduce((sum, h) => sum + h, 0);
    const offset = total;
    const width = 2 * total + 1;
    let step = 0;

    // dp[d + offset] = best total (left + right) with difference d; -1 = unreachable.
    const dp: number[] = new Array<number>(width).fill(-1);
    dp[offset] = 0;

    // The full table kept for display; row r shows dp after the first r rods.
    const table: number[][] = Array.from({ length: n + 1 }, () =>
        new Array<number>(width).fill(-1),
    );
    table[0]![offset] = 0;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Tallest billboard from rods [${rods.join(", ")}]: start with an empty support pair.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rods: n, span: total },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table, new Map([[`0,${offset}`, "highlight"]])),
        edges: [],
        description:
            "dp[d] is the best total height with left - right = d; the offset column is difference zero.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { rods: n, span: total },
    };
    step += 1;

    for (let r = 0; r < n; r += 1) {
        const h = rods[r] as number;
        const prev = dp.slice();
        table[r + 1] = dp.slice();

        yield {
            stepNumber: step,
            entities: makeCells(table, new Map([[`${r},${offset}`, "highlight"]])),
            edges: [],
            description: `Rod ${r} (length ${h}): snapshot the previous row before placing it.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rod: r, length: h },
        };
        step += 1;

        // Skipping the rod leaves the row unchanged.
        for (let idx = 0; idx < width; idx += 1) {
            if (prev[idx]! > dp[idx]!) {
                dp[idx] = prev[idx]!;
            }
        }
        table[r + 1] = dp.slice();

        yield {
            stepNumber: step,
            entities: makeCells(table, new Map([[`${r},${offset}`, "highlight"]])),
            edges: [],
            description: `Leave rod ${h} unused: every state is carried over unchanged.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rod: r, length: h },
        };
        step += 1;

        for (let idx = 0; idx < width; idx += 1) {
            const base = prev[idx]!;
            if (base < 0) {
                continue;
            }

            const leftIdx = idx + h;
            if (leftIdx < width && base + h > dp[leftIdx]!) {
                dp[leftIdx] = base + h;
                table[r + 1] = dp.slice();
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        table,
                        new Map<string, EntityState>([
                            [`${r + 1},${leftIdx}`, "comparing"],
                            [`${r},${idx}`, "highlight"],
                        ]),
                    ),
                    edges: [],
                    description: `Put ${h} on the left: difference ${idx - offset} → ${leftIdx - offset}, total ${dp[leftIdx]}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { rod: r, difference: leftIdx - offset, total: dp[leftIdx] },
                };
                step += 1;
            }

            const rightIdx = idx - h;
            if (rightIdx >= 0 && base + h > dp[rightIdx]!) {
                dp[rightIdx] = base + h;
                table[r + 1] = dp.slice();
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        table,
                        new Map<string, EntityState>([
                            [`${r + 1},${rightIdx}`, "comparing"],
                            [`${r},${idx}`, "highlight"],
                        ]),
                    ),
                    edges: [],
                    description: `Put ${h} on the right: difference ${idx - offset} → ${rightIdx - offset}, total ${dp[rightIdx]}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { rod: r, difference: rightIdx - offset, total: dp[rightIdx] },
                };
                step += 1;
            }
        }
    }

    const height = (dp[offset] ?? 0) / 2;
    yield {
        stepNumber: step,
        entities: makeCells(table, new Map([[`${n},${offset}`, "sorted"]])),
        edges: [],
        description: `Tallest balanced billboard = ${height} (dp[0] = ${dp[offset]} split evenly).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { height, rods: n, span: total },
    };
}

/** The Tallest Billboard module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tallest-billboard",
    name: "Tallest Billboard",
    category: "dynamic-programming",
    complexity: { time: "O(n·S)", space: "O(S)" },
    defaultInput: { rods: [3, 4, 5, 6] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp over height differences, offset by the total rod length S",
        "dp[d] <- best total height of both supports with left - right = d",
        "for each rod h: remember the previous dp row",
        "leave the rod unused: dp[d] <- max(dp[d], previous[d])",
        "put h on the left: dp[d + h] <- max(dp[d + h], previous[d] + h)",
        "put h on the right: dp[d - h] <- max(dp[d - h], previous[d] + h)",
        "answer <- dp[0] / 2, the tallest equal-height billboard",
    ],
    education: {
        intuition:
            "Balancing two supports is really a question about their difference. Track, for every possible difference, the largest total height that achieves it. Adding a rod grows the total by its length and moves the difference up or down depending on the side. A balanced billboard is simply the difference-zero state, halved.",
        invariants: [
            "dp[d] is the maximum left + right over all placements whose supports differ by d.",
            "Unreachable differences stay at -1, so they never leak into a transition.",
            "After the last rod, dp[0] is even and equals twice the best common height.",
        ],
        correctness:
            "Every placement of the rods corresponds to a sequence of choices skip / left / right, and the recurrence explores exactly those choices, keeping the best total per difference. Conversely every state in dp is produced by some placement. So after all rods, dp[0] is the maximum total height with equal supports, and dividing by two gives the maximum common height.",
        complexityRationale:
            "There are 2S + 1 difference states and each rod scans them once, giving O(n·S) time. A rolling array of 2S + 1 entries suffices for O(S) space; the visualization stores all rows to draw the table.",
        uses: [
            "Fair two-way partitioning with a discarded remainder",
            "Balancing workloads across two identical machines",
            "Signed-sum dynamic programming, the same shape as partition problems",
        ],
        references: [
            "LeetCode 956, 'Tallest Billboard'",
            "Kellerer, Pferschy, and Pisinger, Knapsack Problems, Springer, 2004",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6 (subset-sum style DP)",
        ],
        workedExample:
            "For rods [3, 4, 5, 6] the best balance is 3 + 6 = 9 against 4 + 5 = 9, so the billboard is 9 tall. The difference state walks 0 → +3 → -1 → +4 → 0 while the stored total reaches 18, and 18 / 2 = 9.",
    },
};

export default module;
