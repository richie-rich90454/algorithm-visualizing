/**
 * aztec-diamond-domino-tiling.ts - Domino Tilings of the Aztec Diamond
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Aztec diamond of order n is the set of unit squares on a 2n by 2n board
 * whose centers satisfy |x - n| + |y - n| <= n. A domino covers two edge
 * adjacent squares. The module counts every perfect domino covering with a
 * profile DP: cells are scanned row by row and the state is a bitmask of the
 * cells already covered by a domino sticking down from the row above.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^(2n) · n^2) over the profile states of each row
 *   Space: O(2^(2n)) for the current and next profile tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Diamond cells are grid cells; rows already scanned are GREEN (sorted).
 *   - The row being scanned is BLUE (active) and the current cell is YELLOW.
 *   - Cells outside the diamond are simply absent from the frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The number of tilings is 2^(n(n+1)/2): 2, 8, 64, 1024, ...
 *   - Every profile mask records only cells covered from the row above.
 *   - A horizontal domino marks the next cell; a vertical one marks the cell
 *     directly below, which becomes a bit in the next row's mask.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** True when the cell at (row, col) belongs to the order-n Aztec diamond. */
function inDiamond(row: number, col: number, n: number): boolean {
    return Math.abs(2 * col + 1 - 2 * n) + Math.abs(2 * row + 1 - 2 * n) <= 2 * n;
}

/** Build the diamond cells, shading rows by scan progress. */
function makeCells(n: number, activeRow: number, focus?: [number, number]): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < 2 * n; row += 1) {
        for (let col = 0; col < 2 * n; col += 1) {
            if (!inDiamond(row, col, n)) continue;
            let state: EntityState = "idle";
            if (row < activeRow) state = "sorted";
            else if (row === activeRow) state = "active";
            if (focus && focus[0] === row && focus[1] === col) state = "comparing";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: "",
                value: `${row},${col}`,
                state,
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

interface LogEvent {
    kind: "outside" | "covered" | "horizontal" | "vertical";
    row: number;
    col: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { order?: number } | null) ?? {};
    const n =
        Number.isInteger(task.order) && (task.order ?? 0) >= 1 && (task.order ?? 0) <= 5
            ? (task.order as number)
            : 3;
    const width = 2 * n;
    const height = 2 * n;

    let dp = new Map<number, number>([[0, 1]]);
    const rowTotals: number[] = [];
    const events: LogEvent[] = [];
    const seen = new Set<string>();

    for (let row = 0; row < height; row += 1) {
        const next = new Map<number, number>();
        for (const [mask, ways] of dp) {
            const fill = (col: number, current: number, below: number): void => {
                if (col === width) {
                    next.set(below, (next.get(below) ?? 0) + ways);
                    return;
                }
                if (!inDiamond(row, col, n)) {
                    if (!seen.has("outside")) {
                        seen.add("outside");
                        events.push({ kind: "outside", row, col });
                    }
                    fill(col + 1, current, below);
                    return;
                }
                if ((current & (1 << col)) !== 0) {
                    if (!seen.has("covered")) {
                        seen.add("covered");
                        events.push({ kind: "covered", row, col });
                    }
                    fill(col + 1, current, below);
                    return;
                }
                if (
                    col + 1 < width &&
                    inDiamond(row, col + 1, n) &&
                    (current & (1 << (col + 1))) === 0
                ) {
                    if (!seen.has("horizontal")) {
                        seen.add("horizontal");
                        events.push({ kind: "horizontal", row, col });
                    }
                    fill(col + 2, current, below);
                }
                if (row + 1 < height && inDiamond(row + 1, col, n)) {
                    if (!seen.has("vertical")) {
                        seen.add("vertical");
                        events.push({ kind: "vertical", row, col });
                    }
                    fill(col + 1, current, below | (1 << col));
                }
            };
            fill(0, mask, 0);
        }
        dp = next;
        let total = 0;
        for (const value of dp.values()) total += value;
        rowTotals.push(total);
    }
    const answer = dp.get(0) ?? 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(n, -1),
        edges: [],
        description: `Aztec diamond of order ${n} on a ${width} by ${height} board.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(n, -1),
        edges: [],
        description: "The profile starts empty: no cell is covered from above.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, profiles: dp.size },
    };
    step += 1;

    for (let row = 0; row < height; row += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(n, row),
            edges: [],
            description: `Scan row ${row} left to right.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, row },
        };
        step += 1;
        for (const event of events.filter((item) => item.row === row)) {
            const line =
                event.kind === "outside"
                    ? 3
                    : event.kind === "covered"
                      ? 4
                      : event.kind === "horizontal"
                        ? 5
                        : 6;
            const action =
                event.kind === "outside"
                    ? "skip it because it lies outside the diamond"
                    : event.kind === "covered"
                      ? "it is already covered, so the state carries forward"
                      : event.kind === "horizontal"
                        ? "place a horizontal domino and mark the next cell"
                        : "place a vertical domino and mark the cell below";
            yield {
                stepNumber: step,
                entities: makeCells(n, row, [event.row, event.col]),
                edges: [],
                description: `Cell (${event.row}, ${event.col}): ${action}.`,
                codeLineNumber: line,
                layout: "grid",
                meta: { n, row, col: event.col },
            };
            step += 1;
        }
        yield {
            stepNumber: step,
            entities: makeCells(n, row),
            edges: [],
            description: `After row ${row}: ${rowTotals[row] ?? 0} partial tilings across ${
                dp.size
            } profiles.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: { n, row, partial: rowTotals[row] ?? 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(n, height),
        edges: [],
        description: `The empty profile is reached ${answer} times.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { n, answer },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(n, height),
        edges: [],
        description: `Done: the Aztec diamond of order ${n} has ${answer} domino tilings.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { n, answer },
    };
}

const module: AlgorithmModule = {
    id: "aztec-diamond-domino-tiling",
    name: "Aztec Diamond Domino Tilings",
    category: "dynamic-programming",
    complexity: { time: "O(2^(2n) n^2)", space: "O(2^(2n))" },
    defaultInput: { order: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the order-n Aztec diamond and scan its cells row by row",
        "state <- bitmask of cells already covered by a domino from the row above",
        "for each cell (row, col) in row-major order",
        "if the cell lies outside the diamond: skip it",
        "if the cell is already covered: carry the state forward",
        "otherwise place a horizontal domino and mark the next cell",
        "or place a vertical domino and mark the cell below",
        "add the ways of both branches into the next profile table",
        "the empty profile at the end counts every complete tiling",
        "done: T(n) domino tilings",
    ],
    education: {
        intuition:
            "A domino tiling is a perfect matching of the diamond's cells, so it can be counted one row at a time. When the scan reaches a cell, the only thing the future needs to know is whether that cell was already covered by a vertical domino from the row above. That yes-or-no information for a whole row is a bitmask, and the number of ways to reach each mask is all the DP has to store.",
        invariants: [
            "Every profile bit marks a cell covered from the previous row.",
            "Every partial tiling counted in a profile is disjoint and covers all cells above the scan line.",
            "The sum over profiles after row r counts every valid covering of rows 0..r.",
        ],
        correctness:
            "Consider the first uncovered cell in row-major order. Any tiling of the remaining region either covers it with a horizontal domino, which forces the next cell too, or with a vertical domino, which forces the cell below. These two cases are disjoint and exhaustive, and each leads to a smaller valid profile problem. The DP adds the counts of both branches, so by induction on the number of remaining cells it counts every tiling exactly once. After the last row the only legal profile is empty, so its count is the answer.",
        complexityRationale:
            "A row has 2n cells, so there are at most 2^(2n) profile masks, and each mask tries a constant number of placements per cell. Over 2n rows this gives O(2^(2n) n^2) time. Only two row tables are alive at once, which is O(2^(2n)) space.",
        uses: [
            "Counting perfect matchings of a structured planar graph",
            "A worked example of profile dynamic programming",
            "The starting point for the Arctic circle phenomenon in random tilings",
        ],
        references: [
            "Elkies, Kuperberg, Larsen, and Propp, Alternating sign matrices and domino tilings, 1992",
            "Stanley, Enumerative Combinatorics, Volume 1, domino tilings",
            "Propp, Enumeration of matchings: problems and progress, 1999",
        ],
        workedExample:
            "For order 2 the diamond has 12 cells on a 4 by 4 board. The profile DP ends with 8 tilings, matching 2^(2*3/2) = 2^3 = 8.",
    },
};

export default module;
