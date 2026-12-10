/**
 * n-queens.ts – N-Queens (Backtracking)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Place n queens on an n × n board so that no two share a row, column, or
 * diagonal. The search fills one column at a time: try every row, check it
 * against the queens already placed, recurse when it is safe, and undo the
 * choice when the deeper search fails. Every complete board is a solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) worst case, much less with pruning
 *   Space: O(n) for the row array plus recursion, O(n²) per drawn board
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Placed queens are PURPLE (pivot); the newest one is PINK (highlight).
 *   - The candidate square is YELLOW (comparing).
 *   - Queens that attack the candidate turn RED (error).
 *   - A completed solution turns every queen GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly one queen per column, so columns never conflict.
 *   - Row and diagonal conflicts are the only checks needed.
 *   - Counts: n = 4 gives 2, n = 5 gives 10, n = 6 gives 4 solutions.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_N = 5;

function makeCells(
    n: number,
    queenRow: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            const index = row * n + col;
            const isQueen = queenRow[col] === row;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: isQueen ? "Q" : "",
                value: isQueen ? "Q" : "",
                state: states.get(index) ?? (isQueen ? "pivot" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, queen: isQueen },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.floor(task.n) : DEFAULT_N;
    const n = requested >= 1 && requested <= 8 ? requested : DEFAULT_N;

    const queenRow: number[] = new Array(n).fill(-1);
    let step = 0;
    let solutions = 0;
    let placements = 0;
    let backtracks = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(n, queenRow, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, solutions, placements, backtracks, ...extra },
    });

    const at = (row: number, col: number): number => row * n + col;

    yield frame(new Map(), `Empty ${n} × ${n} board – start with column 0.`, 0);
    step += 1;

    function* place(col: number): Generator<VisualFrame, void, unknown> {
        if (col === n) {
            solutions += 1;
            const states = new Map<number, EntityState>();
            for (let c = 0; c < n; c += 1) {
                states.set(at(queenRow[c] as number, c), "sorted");
            }
            yield frame(
                states,
                `Solution ${solutions}: ${queenRow.map((row) => row + 1).join(", ")} (rows by column).`,
                1,
                { solution: [...queenRow] },
            );
            step += 1;
            return;
        }

        let placedAny = false;
        for (let row = 0; row < n; row += 1) {
            yield frame(
                new Map([[at(row, col), "comparing"]]),
                `Try row ${row} in column ${col}.`,
                2,
                { row, col },
            );
            step += 1;

            const conflicts: number[] = [];
            for (let c = 0; c < col; c += 1) {
                const other = queenRow[c] as number;
                if (other === row || Math.abs(other - row) === col - c) {
                    conflicts.push(c);
                }
            }

            const checkStates = new Map<number, EntityState>();
            checkStates.set(at(row, col), "comparing");
            for (const c of conflicts) {
                checkStates.set(at(queenRow[c] as number, c), "error");
            }
            yield frame(
                checkStates,
                `Check row ${row}: ${conflicts.length} conflicting queen(s).`,
                3,
                { row, col, conflicts: conflicts.length },
            );
            step += 1;

            if (conflicts.length === 0) {
                placedAny = true;
                queenRow[col] = row;
                placements += 1;
                const placedStates = new Map<number, EntityState>();
                for (let c = 0; c <= col; c += 1) {
                    placedStates.set(at(queenRow[c] as number, c), c === col ? "highlight" : "pivot");
                }
                yield frame(placedStates, `Place a queen at (${row}, ${col}).`, 4, { row, col });
                step += 1;

                yield* place(col + 1);

                queenRow[col] = -1;
                const removedStates = new Map<number, EntityState>();
                for (let c = 0; c < col; c += 1) {
                    removedStates.set(at(queenRow[c] as number, c), "pivot");
                }
                yield frame(
                    removedStates,
                    `Remove the queen at (${row}, ${col}) and try the next row.`,
                    6,
                    { row, col },
                );
                step += 1;
            }
        }

        if (!placedAny) {
            backtracks += 1;
            const states = new Map<number, EntityState>();
            for (let row = 0; row < n; row += 1) {
                states.set(at(row, col), "error");
            }
            yield frame(states, `No row works in column ${col} – backtrack.`, 5, { col });
            step += 1;
        }
    }

    yield* place(0);

    yield frame(
        new Map(),
        `Done: ${solutions} solution(s), ${placements} placements, ${backtracks} backtrack(s).`,
        7,
        { solutionCount: solutions },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Because each column holds at most one queen, fill columns left to right. For the current column try each row; a row is safe when no earlier queen shares it or sits on a diagonal. If a row is safe, commit it and move on; when the deeper search fails, undo the choice and try the next row. A full board is a solution.",
        invariants: [
            "After column c is placed, columns 0..c each hold exactly one queen.",
            "No two placed queens share a row, column, or diagonal.",
            "Backtracking restores the board to exactly its state before the choice.",
        ],
        correctness:
            "Every solution is reached because the search tries every row for every column in order. No invalid partial board is extended, since a row is only accepted when it conflicts with no placed queen. When all rows fail, no completion exists for the current prefix, so backtracking is safe. Thus exactly the valid full boards are counted.",
        complexityRationale:
            "Without pruning there are n choices per column and n columns, giving O(n!) candidate boards. Conflict checks cost O(n) per attempt, and pruning cuts most branches. The row array and recursion use O(n) space, while each drawn board has n² cells.",
        uses: [
            "Teaching backtracking and constraint propagation",
            "Benchmarking pruning strategies in constraint solvers",
            "Generating test boards for chess and puzzle engines",
        ],
        references: [
            "Wirth, Algorithms + Data Structures = Programs, 1976",
            "OEIS A000170 – number of n-queens solutions",
            "Knuth, The Art of Computer Programming, Vol. 4, backtracking",
        ],
        workedExample:
            "For n = 4, trying row 0 in column 0 leads to no completion, so the search backs up. Placing rows 1, 3, 0, 2 (by column) is valid, as is rows 2, 0, 3, 1. The final count is 2.",
    },
    id: "n-queens",
    name: "N-Queens",
    category: "math",
    complexity: { time: "O(n!)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty n × n board and column ← 0",
        "if column = n: record a solution and return",
        "try each row r in the current column",
        "check r against every placed queen (row and diagonals)",
        "if r is safe: place a queen and recurse on the next column",
        "if no row works: backtrack to the previous column",
        "remove the queen and try the next row",
        "done: report every solution found",
    ],
};

export default module;
