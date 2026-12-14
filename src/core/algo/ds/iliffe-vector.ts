/**
 * iliffe-vector.ts – Iliffe Vector for Ragged Multidimensional Arrays
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An Iliffe vector represents a multidimensional array as a vector of
 * pointers: entry i points to the row (or lower-dimensional subarray) for
 * index i. Rows can have different lengths, so the representation handles
 * ragged matrices naturally, and an access (i, j) costs one pointer follow
 * plus one row lookup. This module applies a sequence of set, get, and
 * delete-row operations to such a structure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per access after the row pointer is followed
 *   Space: O(rows + stored elements) – one pointer per row
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the pointer vector; `r3` means the entry points to row 3.
 *   - `∅` marks a missing row (never allocated or deleted).
 *   - The addressed cell is YELLOW (comparing); a written cell turns GREEN.
 *   - A deleted row turns RED (error) before it disappears.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Rows are independent, so their lengths can differ.
 *   - Following a missing pointer is a bounds error, reported as empty.
 *   - The pointer vector never has to move its rows when one row grows.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Operation = ["set" | "get" | "delete", number, number?, number?];

interface Task {
    operations?: Operation[];
}

const DEFAULT_OPERATIONS: Operation[] = [
    ["set", 0, 0, 5],
    ["set", 0, 2, 7],
    ["set", 1, 1, 3],
    ["get", 0, 2],
    ["get", 1, 0],
    ["set", 2, 0, 9],
    ["delete", 1, 0, 0],
    ["get", 1, 1],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const operations = Array.isArray(task.operations) ? task.operations : DEFAULT_OPERATIONS;

    const rows: Array<Array<number | undefined> | undefined> = [];
    let step = 0;

    const frame = (
        line: number,
        description: string,
        topStates: Map<number, EntityState> = new Map(),
        cellStates: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const width = Math.max(1, rows.length);
        for (let index = 0; index < width; index += 1) {
            const row = rows[index];
            entities.push({
                id: `top-${index}`,
                type: "cell",
                label: row ? `r${index}` : "∅",
                value: index,
                state: topStates.get(index) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, pointer: row ? index : -1 },
            });
        }
        rows.forEach((row, rowIndex) => {
            if (!row) {
                return;
            }
            row.forEach((value, colIndex) => {
                entities.push({
                    id: `cell-${rowIndex}-${colIndex}`,
                    type: "cell",
                    label: value === undefined ? "·" : String(value),
                    value: value ?? 0,
                    state: cellStates.get(`${rowIndex},${colIndex}`) ?? "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: rowIndex + 1, col: colIndex, rowIndex, colIndex },
                });
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rowCount: rows.filter(Boolean).length,
                lengths: rows.map((row) => (row ? row.length : -1)).join(","),
                ...extra,
            },
        };
    };

    yield frame(0, "Start with an empty Iliffe pointer vector.", new Map(), new Map(), {
        lengths: "",
    });

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const op = operations[opIndex];
        if (!Array.isArray(op) || op.length < 2) {
            continue;
        }
        const kind = op[0];
        const i = Math.max(0, Math.floor(Number(op[1])));
        const j = Math.max(0, Math.floor(Number(op[2] ?? 0)));
        const value = Math.floor(Number(op[3] ?? 0));

        yield frame(1, `Operation ${opIndex + 1}: ${kind} at row ${i}, column ${j}.`, new Map(), new Map(), {
            operation: `${kind}(${i},${j})`,
        });

        if (kind === "delete") {
            const existed = i < rows.length && rows[i] !== undefined;
            if (existed) {
                rows[i] = undefined;
            }
            yield frame(
                2,
                existed ? `Deleted row ${i}; the pointer becomes empty.` : `Row ${i} was already empty.`,
                new Map([[i, existed ? "error" : "unvisited"]]),
                new Map(),
                { deleted: existed },
            );
            continue;
        }

        if (kind === "get") {
            const row = rows[i];
            if (!row) {
                yield frame(
                    2,
                    `Pointer ${i} is empty, so get(${i}, ${j}) returns nothing.`,
                    new Map([[i, "error"]]),
                    new Map(),
                    { result: "empty" },
                );
                continue;
            }
            const result = row[j];
            yield frame(
                3,
                `Follow pointer ${i} and read column ${j}: ${result === undefined ? "unset" : result}.`,
                new Map([[i, "comparing"]]),
                new Map([[`${i},${j}`, "comparing"]]),
                { result: result === undefined ? "unset" : result },
            );
            continue;
        }

        // set
        const grewVector = i >= rows.length;
        if (grewVector) {
            while (rows.length <= i) {
                rows.push(undefined);
            }
            yield frame(4, `Grew the pointer vector to ${rows.length} entries.`, new Map([[i, "comparing"]]), new Map(), {
                pointerLength: rows.length,
            });
        }
        let row = rows[i];
        const allocated = !row;
        if (!row) {
            row = [];
            rows[i] = row;
        }
        const grewRow = row.length <= j;
        while (row.length <= j) {
            row.push(undefined);
        }
        if (allocated || grewRow) {
            yield frame(
                5,
                allocated
                    ? `Allocated row ${i} with ${row.length} slot(s).`
                    : `Grew row ${i} to ${row.length} slot(s).`,
                new Map([[i, "comparing"]]),
                new Map([[`${i},${j}`, "comparing"]]),
                { rowLength: row.length },
            );
        }
        row[j] = value;
        yield frame(
            3,
            `Wrote ${value} at (${i}, ${j}) inside row ${i}.`,
            new Map([[i, "sorted"]]),
            new Map([[`${i},${j}`, "sorted"]]),
            { written: value },
        );
    }

    yield frame(
        6,
        `Done: ${rows.filter(Boolean).length} row(s) with lengths [${rows
            .map((row) => (row ? row.length : 0))
            .join(", ")}].`,
        new Map(rows.map((row, index) => [index, row ? ("sorted" as EntityState) : ("unvisited" as EntityState)])),
        new Map(),
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "iliffe-vector",
    name: "Iliffe Vector",
    category: "data-structures",
    complexity: { time: "O(1) access", space: "O(rows + elements)" },
    defaultInput: { operations: DEFAULT_OPERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate an empty vector of row pointers",
        "read the operation's row index i and column index j",
        "follow pointer i to the row, or report an empty row",
        "read or write element j inside that row",
        "on a write past the end, grow the pointer vector",
        "allocate a row of the needed length and fill new slots",
        "done: every operation has been applied to the ragged matrix",
    ],
    education: {
        intuition:
            "A rectangular matrix can be one flat block, but a ragged matrix has rows of different lengths. An Iliffe vector stores a top-level vector of row pointers; each pointer leads to an independent row. Looking up (i, j) is then a pointer follow and an index, and growing one row never disturbs the others.",
        invariants: [
            "Pointer i is either empty or points to exactly one row.",
            "The length of row i is independent of every other row.",
            "Reading an unset cell returns undefined, and reading an empty pointer returns nothing.",
        ],
        correctness:
            "Each set writes the requested cell after ensuring the pointer and row exist, so the stored value is exactly the last written value at that coordinate. Each get follows the same pointer and reads the same cell, so it returns that value or reports an empty or unset cell. Deleting a row clears only its pointer, which makes every later access to that row report empty, matching the definition of a removed row.",
        complexityRationale:
            "Following the top-level pointer is one array access and indexing the row is another, so an access is O(1) in the row and column. The pointer vector has one entry per possible row and the rows store only allocated cells, so the space is proportional to the rows plus the stored elements.",
        uses: [
            "Ragged multi-dimensional arrays in interpreters",
            "Sparse or triangular matrices with variable row lengths",
            "Teaching pointer-based array representations in systems courses",
        ],
        references: [
            "J. K. Iliffe, Basic Machine Principles, American Elsevier, 1968",
            "Aho, Hopcroft, and Ullman, Data Structures and Algorithms, 1983",
        ],
        workedExample:
            "After setting (0,0)=5, (0,2)=7, and (1,1)=3, the pointer vector is r0, r1. Row 0 has length 3 with cells 5, unset, 7, and row 1 has length 2 with cells unset, 3. Reading (1,0) follows r1 and returns unset.",
    },
};

export default module;
