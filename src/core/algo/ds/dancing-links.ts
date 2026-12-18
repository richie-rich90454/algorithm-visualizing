/**
 * dancing-links.ts – Dancing Links (Algorithm X)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Dancing links is Knuth's technique for solving exact-cover problems. A
 * sparse binary matrix is stored as circular doubly linked lists: each 1 is a
 * node linked left/right along its row and up/down along its column, and each
 * column has a header that counts its remaining 1s. Covering a column unlinks
 * it and every row that uses it; uncovering reverses the pointer changes
 * exactly, so backtracking is cheap. Algorithm X picks the column with the
 * fewest 1s, tries each of its rows, and recurses.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search: O(number of solutions × matrix size) worst case, exponential
 *   Space:  O(number of 1s in the matrix)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every matrix entry is a cell labeled 1 or · at (row, column).
 *   - The chosen column is YELLOW (comparing); a chosen row is GREEN.
 *   - Columns removed by cover are dimmed (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Covering a column removes exactly the rows that contain it.
 *   - Uncover restores the matrix to its previous state.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface DlTask {
    rows?: number[][];
}

const DEFAULT_ROWS: number[][] = [
    [0, 3, 6],
    [0, 3],
    [3, 4, 6],
    [2, 4, 5],
    [1, 2, 5, 6],
    [1, 6],
];

class DlNode {
    row: number;
    col: DlColumn | null;
    up: DlNode = this;
    down: DlNode = this;
    left: DlNode = this;
    right: DlNode = this;

    constructor(row: number, col: DlColumn | null) {
        this.row = row;
        this.col = col;
    }
}

class DlColumn extends DlNode {
    size = 0;
    name: number;

    constructor(name: number) {
        super(-1, null);
        this.name = name;
        this.col = this;
    }
}

/**
 * The Dancing Links generator.
 *
 * @param input `{ rows }` – each row lists the columns where the matrix has a 1.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DlTask | null) ?? {};
    const rows = task.rows ?? DEFAULT_ROWS;
    const columnCount = rows.reduce((max, row) => row.reduce((m, c) => Math.max(m, c + 1), max), 0);

    const header = new DlColumn(-1);
    const columns: DlColumn[] = [];
    let last: DlNode = header;
    for (let c = 0; c < columnCount; c += 1) {
        const column = new DlColumn(c);
        column.up = column;
        column.down = column;
        column.left = last;
        last.right = column;
        column.right = header;
        header.left = column;
        last = column;
        columns.push(column);
    }

    rows.forEach((rowColumns, rowIndex) => {
        let first: DlNode | null = null;
        let prev: DlNode | null = null;
        for (const c of rowColumns) {
            const column = columns[c];
            if (!column) {
                continue;
            }
            const node = new DlNode(rowIndex, column);
            node.up = column.up;
            node.down = column;
            column.up.down = node;
            column.up = node;
            column.size += 1;
            if (!first) {
                first = node;
            } else {
                (prev as DlNode).right = node;
                node.left = prev as DlNode;
            }
            prev = node;
        }
        if (first && prev) {
            prev.right = first;
            first.left = prev;
        }
    });

    const covered = new Set<number>();
    const solution: number[] = [];
    const solutions: number[][] = [];
    let step = 0;
    const frames: VisualFrame[] = [];

    const record = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < rows.length; r += 1) {
            const row = rows[r] as number[];
            for (let c = 0; c < columnCount; c += 1) {
                const present = row.includes(c);
                let state: EntityState = present ? "unvisited" : "idle";
                if (present && covered.has(c)) {
                    state = "visited";
                }
                if (solution.includes(r)) {
                    state = "sorted";
                }
                entities.push({
                    id: `cell-${r}-${c}`,
                    type: "cell",
                    label: present ? "1" : "·",
                    value: present ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        frames.push({
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                solution: [...solution],
                solutionCount: solutions.length,
                columnSizes: columns.map((column) => column.size),
                ...extra,
            },
        });
        step += 1;
    };

    const cover = (column: DlColumn): void => {
        column.right.left = column.left;
        column.left.right = column.right;
        for (let i = column.down; i !== column; i = i.down) {
            for (let j = i.right; j !== i; j = j.right) {
                j.down.up = j.up;
                j.up.down = j.down;
                (j.col as DlColumn).size -= 1;
            }
        }
        covered.add(column.name);
    };

    const uncover = (column: DlColumn): void => {
        for (let i = column.up; i !== column; i = i.up) {
            for (let j = i.left; j !== i; j = j.left) {
                (j.col as DlColumn).size += 1;
                j.down.up = j;
                j.up.down = j;
            }
        }
        column.right.left = column;
        column.left.right = column;
        covered.delete(column.name);
    };

    const search = (): void => {
        if (header.right === header) {
            solutions.push([...solution]);
            record(`Exact cover found: rows [${solution.join(", ")}].`, 1, {
                op: "solution",
                result: true,
            });
            return;
        }

        let chosen: DlColumn | null = null;
        for (let node = header.right; node !== header; node = node.right) {
            const column = node as DlColumn;
            if (!chosen || column.size < chosen.size) {
                chosen = column;
            }
        }
        if (!chosen) {
            return;
        }
        const column = chosen;
        record(`Choose column ${column.name} – it has ${column.size} remaining 1s.`, 2, {
            op: "choose",
            column: column.name,
        });

        cover(column);
        record(`Cover column ${column.name} and every row that uses it.`, 2, {
            op: "cover",
            column: column.name,
        });

        for (let row = column.down; row !== column; row = row.down) {
            record(`Try row ${row.row} of column ${column.name}.`, 3, {
                op: "row",
                row: row.row,
            });
            solution.push(row.row);
            record(`Partial solution is now [${solution.join(", ")}].`, 3, {
                op: "push",
                row: row.row,
            });

            for (let node = row.right; node !== row; node = node.right) {
                cover(node.col as DlColumn);
            }
            record(`Cover every column used by row ${row.row}.`, 3, {
                op: "cover-row",
                row: row.row,
            });

            record(`Recurse with ${solution.length} rows chosen.`, 4, { op: "recurse" });
            search();

            for (let node = row.left; node !== row; node = node.left) {
                uncover(node.col as DlColumn);
            }
            solution.pop();
            record(`Backtrack: uncover row ${row.row}'s columns and remove it.`, 5, {
                op: "backtrack",
                row: row.row,
            });
        }

        uncover(column);
        record(`Uncover column ${column.name} and return to the caller.`, 6, {
            op: "uncover",
            column: column.name,
        });
    };

    record("Build the sparse matrix as circular doubly linked lists.", 0, { op: "init" });
    search();
    record(`Done – ${solutions.length} exact cover(s) reported.`, 7, {
        op: "done",
        solutions: solutions.map((coverRows) => [...coverRows]),
        result: true,
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The Dancing Links module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Exact cover asks for a set of rows that hits every column exactly once. Dancing links stores the matrix as circular doubly linked lists so that removing a column and its rows is a few pointer changes, and restoring them is the same changes in reverse. Algorithm X explores the resulting search tree, always branching on the column with the fewest choices.",
        invariants: [
            "A column header's size equals the number of rows still linked to it.",
            "Covering a column removes exactly the rows that contain a 1 in it.",
            "Uncovering restores every pointer changed by the matching cover.",
        ],
        correctness:
            "At each step the chosen column must be covered exactly once, so branching over its remaining rows is exhaustive. Covering removes all rows that would cover that column twice, pruning impossible branches without losing any solution. When no columns remain, the chosen rows form an exact cover. Uncover restores the exact previous state, so the recursion enumerates every cover and nothing else.",
        complexityRationale:
            "Covering and uncovering cost time proportional to the number of 1s removed or restored. The search tree can have exponentially many nodes in the worst case, so the total is exponential in the number of columns; the storage is exactly the number of 1s plus one header per column.",
        uses: [
            "Exact cover puzzles such as pentominoes, Sudoku, and N-queens",
            "Tiling and polyomino packing",
            "Constraint satisfaction with sparse binary constraints",
            "Set partitioning in scheduling",
        ],
        references: [
            "D. E. Knuth, Dancing Links, Millenial Perspectives in Computer Science, 2000",
            "D. E. Knuth, The Art of Computer Programming, Volume 4B (exact cover)",
        ],
        workedExample:
            "With rows {0,3,6}, {0,3}, {3,4,6}, {2,4,5}, {1,2,5,6}, {1,6} over columns 0..6, Algorithm X branches on column 0, which has two rows. Trying {0,3,6} leaves column 1 only coverable by rows that reuse column 6, so that branch backtracks. Trying {0,3} succeeds with {2,4,5} and {1,6}: their union is exactly every column once. The only exact cover is rows 1, 3, and 5.",
    },
    id: "dancing-links",
    name: "Dancing Links (Algorithm X)",
    category: "data-structures",
    complexity: { time: "O(exponential) search", space: "O(1s in matrix)" },
    defaultInput: { rows: DEFAULT_ROWS },
    visualType: "grid",
    run,
    pseudocode: [
        "build the sparse matrix as circular doubly linked node lists",
        "search(): if no column remains, record the current row selection",
        "choose the smallest uncovered column c, then cover c",
        "for each row r linked in column c: add r and cover its columns",
        "  recurse search() with r in the partial solution",
        "  on backtrack: uncover r's columns and remove r",
        "uncover c and return to the caller",
        "done: all exact covers of the matrix are reported",
    ],
};

export default module;
