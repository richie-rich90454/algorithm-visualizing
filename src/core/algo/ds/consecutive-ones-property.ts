/**
 * consecutive-ones-property.ts – Consecutive Ones Property (Backtracking)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A 0-1 matrix has the consecutive ones property (C1P) when its columns can be
 * permuted so that the 1s in every row form one contiguous block. Finding such
 * an order is the matrix form of recognizing interval hypergraphs and is the
 * core step of PQ-tree algorithms.
 *
 * This module solves C1P by constraint-directed backtracking. Each row is in
 * one of three states: not started, open (its block has begun), or closed. A
 * column outside an open row may only be placed when that row has no unplaced
 * columns left, otherwise the row's block would be split. While any row is
 * open and unfinished, the next column must belong to every such row, which
 * prunes most of the search space immediately.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! · r · n) worst case, far less with constraint propagation
 *   Space: O(r + n) beyond the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells are drawn in a grid; placed columns are GREEN.
 *   - Cells of the column being tried are YELLOW; open rows are PURPLE.
 *   - The bottom row shows the order built so far.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A row is never closed while it still has unplaced columns.
 *   - Any order the search returns really makes every row consecutive.
 *   - Failure means no permutation works, because every candidate is tried.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface C1PInput {
    matrix?: number[][];
}

const DEFAULT_MATRIX = [
    [1, 0, 1, 0],
    [1, 1, 0, 1],
    [0, 1, 0, 1],
    [1, 1, 1, 1],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as C1PInput | null) ?? {};
    const matrix = (task.matrix ?? DEFAULT_MATRIX).map((row) => row.map((value) => (value ? 1 : 0)));
    const rows = matrix.length;
    const columns = rows > 0 ? (matrix[0]?.length ?? 0) : 0;

    const state = new Array<number>(rows).fill(0); // 0 not started, 1 open, 2 closed
    const placed = new Array<boolean>(columns).fill(false);
    const order: number[] = [];
    let found = false;
    let explored = 0;
    let step = 0;

    const rowUnplaced = (row: number): number =>
        Array.from({ length: columns }, (_, column) => column).filter(
            (column) => matrix[row]?.[column] === 1 && !placed[column],
        ).length;

    const cells = (activeColumn: number): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let column = 0; column < columns; column += 1) {
                let cellState: EntityState = "unvisited";
                if (column === activeColumn) cellState = "comparing";
                else if (placed[column]) cellState = "sorted";
                else if (state[row] === 1) cellState = "highlight";
                else if (state[row] === 2) cellState = "visited";
                out.push({
                    id: `matrix-${row}-${column}`,
                    type: "cell",
                    label: String(matrix[row]?.[column] ?? 0),
                    value: matrix[row]?.[column] ?? 0,
                    state: cellState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: column },
                });
            }
        }
        for (let position = 0; position < columns; position += 1) {
            const column = order[position];
            out.push({
                id: `order-${position}`,
                type: "cell",
                label: column === undefined ? "·" : String(column),
                value: column ?? -1,
                state: column === undefined ? "unvisited" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rows, col: position, order: position },
            });
        }
        return out;
    };

    const snap = (
        description: string,
        line: number,
        activeColumn = -1,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(activeColumn),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                order: [...order],
                rowStates: state.map((value) => (value === 0 ? "new" : value === 1 ? "open" : "closed")),
                placed: order.length,
                explored,
                found,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Consecutive ones property for a ${rows}×${columns} matrix: every row starts unopened and no column is placed.`,
        0,
    );

    function* search(): Generator<VisualFrame, void, unknown> {
        if (found) return;
        if (order.length === columns) {
            found = true;
            return;
        }
        explored += 1;

        const unplaced = Array.from({ length: columns }, (_, column) => column).filter(
            (column) => !placed[column],
        );
        const openUnfinished = Array.from({ length: rows }, (_, row) => row).filter(
            (row) => state[row] === 1 && rowUnplaced(row) > 0,
        );
        let candidates = unplaced;
        if (openUnfinished.length > 0) {
            candidates = unplaced.filter((column) =>
                openUnfinished.every((row) => matrix[row]?.[column] === 1),
            );
        }
        if (candidates.length === 0) {
            yield snap(
                `Prune: ${openUnfinished.length} open row(s) still need columns, but no unplaced column belongs to all of them.`,
                4,
                -1,
                { reason: "open rows conflict" },
            );
            return;
        }

        for (const column of candidates) {
            if (found) return;
            yield snap(`Try column ${column} at position ${order.length}.`, 1, column, { candidate: column });

            let valid = true;
            for (let row = 0; row < rows; row += 1) {
                if (matrix[row]?.[column] === 1) {
                    if (state[row] === 2) valid = false;
                } else if (state[row] === 1 && rowUnplaced(row) > 0) {
                    valid = false;
                }
            }
            if (!valid) {
                yield snap(
                    `Prune column ${column}: it would split or reopen a row's block.`,
                    4,
                    column,
                    { reason: "block split", candidate: column },
                );
                continue;
            }

            const saved = [...state];
            const started: number[] = [];
            const closed: number[] = [];
            placed[column] = true;
            order.push(column);
            for (let row = 0; row < rows; row += 1) {
                if (matrix[row]?.[column] === 1) {
                    if (state[row] === 0) {
                        state[row] = 1;
                        started.push(row);
                    }
                } else if (state[row] === 1) {
                    state[row] = 2;
                    closed.push(row);
                }
            }

            if (started.length > 0) {
                yield snap(
                    `Column ${column} starts the block${started.length > 1 ? "s" : ""} of row${started.length > 1 ? "s" : ""} ${started.join(", ")}.`,
                    2,
                    column,
                    { started },
                );
            }
            if (closed.length > 0) {
                yield snap(
                    `Column ${column} lies outside row${closed.length > 1 ? "s" : ""} ${closed.join(", ")}, which close${closed.length > 1 ? "" : "s"} with no unplaced columns.`,
                    3,
                    column,
                    { closed },
                );
            }

            yield* search();

            if (!found) {
                placed[column] = false;
                order.pop();
                for (let row = 0; row < rows; row += 1) state[row] = saved[row] ?? 0;
                yield snap(`Backtrack: undo column ${column} and try the next candidate.`, 5, column);
            }
        }
    }

    yield* search();

    yield snap(
        found
            ? `Done: the order ${order.join(", ")} makes every row's 1s consecutive.`
            : "Done: no column order makes every row consecutive.",
        6,
        -1,
        { order: [...order] },
    );
}

const module: AlgorithmModule = {
    id: "consecutive-ones-property",
    name: "Consecutive Ones Property",
    category: "data-structures",
    complexity: { time: "O(n! r n) worst", space: "O(r + n)" },
    defaultInput: { matrix: DEFAULT_MATRIX },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize row states to not started; no column placed",
        "pick the next column from the unplaced candidates",
        "a row opens at its first column",
        "placing a column outside an open row closes it",
        "prune when an open row still has unplaced columns",
        "backtrack to the previous choice on failure",
        "done: each row's columns are consecutive, or no order exists",
    ],
    education: {
        intuition:
            "Think of each row as a stretch of columns that must stay glued together. Once a row starts, you may not walk away from it until all of its columns have been placed. That single rule turns the permutation search into a chain of forced choices: while rows are open, the next column must belong to every unfinished open row. Starting a row and closing a row are the only state changes, so the partial order fully summarizes the past.",
        invariants: [
            "A row marked closed contains no unplaced columns.",
            "Placed columns of every row form one contiguous block in the current order.",
            "The next column belongs to every open unfinished row.",
        ],
        correctness:
            "When a column is appended, a row that contains it either starts or stays open, and a row that does not contain it may close only if it has nothing left to place. Thus the block invariant is preserved by every accepted placement. If the order reaches full length, every row's ones occupy one block. Conversely, if some valid order exists, the search tries every column that could come next without breaking the invariant, so it cannot miss that order; pruned branches are exactly those that already violate a row's block. Hence failure is a proof that no order exists.",
        complexityRationale:
            "In the worst case all n! column orders are explored, and each node checks r rows over n columns, giving O(n!·r·n). Constraint propagation usually forces a single candidate per level, which is why practical PQ-tree problems finish quickly. Storage is the matrix plus the row states, the placed flags, and the order, O(r·n) for the input and O(r+n) extra.",
        uses: [
            "Recognizing interval hypergraphs and interval matrices",
            "The reduction step inside PQ-tree and PC-tree algorithms",
            "Reconstructing linear layouts from overlapping intervals",
        ],
        references: [
            "K. S. Booth and G. S. Lueker, Testing for the Consecutive Ones Property, Interval Graphs, and Graph Planarity Using PQ-Tree Algorithms, JCSS 1976",
            "Fulkerson and Gross, Incidence Matrices and Interval Graphs, 1965",
        ],
        workedExample:
            "For rows {0,2}, {0,1,3}, {1,3}, and {0,1,2,3}, starting with column 0 opens the first two rows: row 0 still needs column 2 while row 1 still needs 1 or 3, so no single column can come next and the branch dies. Starting with column 2 opens rows 0 and 3 and forces column 0, then column 1, then column 3, giving the valid order 2, 0, 1, 3.",
    },
};

export default module;
