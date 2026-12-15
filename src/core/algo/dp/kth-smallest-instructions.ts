/**
 * kth-smallest-instructions.ts - Kth Smallest Instructions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A robot starts at the top-left of a (row + 1) by (col + 1) grid and must walk
 * to the bottom-right using exactly `row` moves "V" (down) and `col` moves "H"
 * (right). Among all such strings, sorted lexicographically with "H" before
 * "V", find the k-th smallest one.
 *
 * The number of completions after a prefix with i V moves and j H moves left
 * is the binomial count ways[i][j] = C(i + j, i). At each position, choosing
 * "H" first leaves ways[i][j - 1] strings; if k fits in that block, "H" is the
 * next character, otherwise skip the block and choose "V".
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(row * col + row + col)
 *   Space: O(row * col)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The binomial table is a grid: row i is V moves left, column j is H moves.
 *   - The cell being filled or consulted is YELLOW (comparing).
 *   - The "H" block that k is compared against is BLUE (active).
 *   - Cells on the chosen prefix path turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - ways[i][j] counts strings with exactly i V and j H moves.
 *   - ways[i][j] = ways[i - 1][j] + ways[i][j - 1].
 *   - At most one of the two blocks at each step contains rank k.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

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
 * Rank-unranking of binary move strings with a binomial table.
 *
 * @param input `{ row, col, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { row?: number; col?: number; k?: number } | null) ?? {};
    const rowCount = Math.max(0, Math.min(12, Math.floor(Number(task.row ?? 2)) || 0));
    const colCount = Math.max(0, Math.min(12, Math.floor(Number(task.col ?? 3)) || 0));
    const ways: number[][] = Array.from({ length: rowCount + 1 }, () =>
        new Array<number>(colCount + 1).fill(0),
    );
    for (let i = 0; i <= rowCount; i += 1) ways[i]![0] = 1;
    for (let j = 0; j <= colCount; j += 1) ways[0]![j] = 1;
    const rawK = Math.floor(Number(task.k ?? 1)) || 1;
    let rank = Math.max(1, rawK);
    let step = 0;
    let instructions = "";
    const path: Array<[number, number]> = [];

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(ways, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { row: rowCount, col: colCount, k: rank, instructions, ...meta },
    });

    yield frame(
        0,
        new Map(Array.from({ length: colCount + 1 }, (_, j) => [`0,${j}`, "sorted"] as [string, EntityState])),
        `Rank ${rank} among strings with ${rowCount} V and ${colCount} H moves; seed the border with ones.`,
    );

    for (let i = 1; i <= rowCount; i += 1) {
        yield frame(
            1,
            new Map(Array.from({ length: colCount + 1 }, (_, j) => [`${i},${j}`, "active"] as [string, EntityState])),
            `Fill row i = ${i} using the row above and the column to the left.`,
            { i },
        );
        for (let j = 1; j <= colCount; j += 1) {
            ways[i]![j] = (ways[i - 1]?.[j] ?? 0) + (ways[i]?.[j - 1] ?? 0);
            yield frame(
                2,
                new Map([
                    [`${i},${j}`, "comparing"],
                    [`${i - 1},${j}`, "active"],
                    [`${i},${j - 1}`, "active"],
                ]),
                `ways[${i}][${j}] = ${ways[i - 1]?.[j] ?? 0} + ${ways[i]?.[j - 1] ?? 0} = ${ways[i]?.[j] ?? 0}.`,
                { i, j, value: ways[i]?.[j] ?? 0 },
            );
        }
    }

    rank = Math.min(rank, ways[rowCount]?.[colCount] ?? 1);
    let v = rowCount;
    let h = colCount;
    while (v + h > 0) {
        path.push([v, h]);
        yield frame(
            3,
            new Map([[`${v},${h}`, "comparing"]]),
            `Choose the next move from state (${v} V, ${h} H) with rank ${rank} remaining.`,
            { v, h },
        );
        const hWays = h > 0 ? (ways[v]?.[h - 1] ?? 0) : 0;
        yield frame(
            4,
            new Map([
                [`${v},${h}`, "comparing"],
                [`${v},${h - 1}`, "active"],
            ]),
            h > 0
                ? `The "H" block holds ${hWays} strings; compare k = ${rank} with it.`
                : `No "H" moves remain, so the "H" block is empty.`,
            { v, h, hWays },
        );
        if (rank <= hWays) {
            instructions += "H";
            h -= 1;
            yield frame(
                5,
                new Map([[`${v},${h}`, "sorted"]]),
                `k = ${rank} is inside the "H" block: append "H" and keep the rank.`,
                { v, h },
            );
        } else {
            instructions += "V";
            rank -= hWays;
            v -= 1;
            yield frame(
                6,
                new Map([[`${v},${h}`, "sorted"]]),
                `Skip the ${hWays} "H" strings: append "V" and lower k to ${rank}.`,
                { v, h },
            );
        }
    }

    const finalStates = new Map<string, EntityState>(
        path.map(([i, j]) => [`${i},${j}`, "sorted"] as [string, EntityState]),
    );
    finalStates.set("0,0", "sorted");
    yield frame(
        7,
        finalStates,
        `Done: the k-th smallest instruction string is "${instructions}".`,
        { instructions, answer: instructions },
    );
}

/** The k-th smallest instructions module, registered with the engine. */
const module: AlgorithmModule = {
    id: "kth-smallest-instructions",
    name: "Kth Smallest Instructions",
    category: "dynamic-programming",
    complexity: { time: "O(row * col + row + col)", space: "O(row * col)" },
    defaultInput: { row: 2, col: 3, k: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set ways[0][j] <- 1 and ways[i][0] <- 1; instructions <- empty",
        "for i <- 1 to row and j <- 1 to col:",
        "ways[i][j] <- ways[i-1][j] + ways[i][j-1]",
        "while i + j > 0:",
        "hWays <- ways[i][j-1] when j > 0, otherwise 0",
        "if k <= hWays: append \"H\"; j <- j - 1",
        "else: append \"V\"; i <- i - 1; k <- k - hWays",
        "done: instructions is the k-th smallest move string",
    ],
    education: {
        intuition:
            "Sorting all move strings lexicographically groups them by their first character: every string starting with H comes before every string starting with V. The size of the H group is a binomial coefficient, so we can decide the first character by comparing k with that size, then recurse on the chosen group. Building the binomial table once makes every later comparison constant time.",
        invariants: [
            "ways[i][j] equals the number of strings with exactly i V and j H moves left.",
            "Before each decision, the target is the k-th smallest string among those with the current remaining counts.",
            "The H block has ways[i][j - 1] strings and the V block has ways[i - 1][j] strings.",
        ],
        correctness:
            "The strings with i V and j H moves split into those beginning with H, of which there are ways[i][j - 1], followed by those beginning with V. Since H is lexicographically smaller, the H block occupies ranks 1 through ways[i][j - 1]. If k lies there the first character is H and the same rank applies to the suffix; otherwise the first character is V and the rank inside the V block is k minus the H block size. Inducting on i + j, with the empty string at rank 1, proves the construction returns exactly the k-th string.",
        complexityRationale:
            "The binomial table has (row + 1)(col + 1) cells, each filled in constant time. The construction makes row + col decisions with constant work each, so the total is O(row * col + row + col) time. The table dominates the O(row * col) space.",
        uses: [
            "Ranking and unranking combinatorial objects such as combinations and lattice paths",
            "Indexing into the lexicographic order of robot or grid move sequences",
            "Compression and sampling of discrete path spaces",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 4A, Section 7.2.1.3, Generating All Combinations",
            "Stanley, Enumerative Combinatorics, Volume 1, Cambridge University Press, 2011",
            "LeetCode problem 1643, Kth Smallest Instructions",
        ],
        workedExample:
            "With 2 V and 3 H moves there are C(5, 2) = 10 strings. For k = 4, the H block at (2, 3) has C(4, 2) = 6 strings, so the first move is H. At (2, 2) the H block has C(3, 2) = 3 strings, which is less than 4, so the next move is V and k drops to 1. Continuing gives \"HVHHV\".",
    },
};

export default module;
