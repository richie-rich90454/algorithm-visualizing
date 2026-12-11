/**
 * robinson-schensted.ts - The Robinson-Schensted Correspondence (RSK).
 *
 * Inserts a permutation into a pair of Young tableaux by the row-bumping rule.
 * The insertion tableau P records the values and the recording tableau Q
 * records the insertion times. Their shared shape encodes deep combinatorial
 * information: the first row is the longest increasing subsequence and the
 * number of rows is the longest decreasing subsequence.
 *
 *   Time:  O(n^2)
 *   Space: O(n^2)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PERMUTATION = [3, 1, 4, 5, 2];

/** Build the cell grid for the insertion tableau. */
function makeCells(
    tableau: number[][],
    size: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
            const value = tableau[row]?.[col] ?? 0;
            const key = `${row}-${col}`;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === 0 ? "" : String(value),
                value,
                state: states.get(key) ?? (value === 0 ? "unvisited" : "visited"),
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { permutation?: number[] } | null) ?? {};
    let permutation = Array.isArray(task.permutation)
        ? task.permutation
              .filter((value) => typeof value === "number" && Number.isInteger(value) && value > 0)
              .slice(0, 12)
        : DEFAULT_PERMUTATION.slice();
    if (new Set(permutation).size !== permutation.length || permutation.length === 0) {
        permutation = DEFAULT_PERMUTATION.slice();
    }
    const size = permutation.length;
    const insertion: number[][] = [];
    const recording: number[][] = [];
    let step = 0;

    const shape = (): number[] => insertion.map((row) => row.length);
    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(insertion, size, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            shape: shape(),
            insertion: insertion.map((row) => row.slice()),
            recording: recording.map((row) => row.slice()),
            lis: insertion[0]?.length ?? 0,
            ...meta,
        },
    });

    yield frame(0, "Start with empty insertion and recording tableaux.");

    for (let index = 0; index < permutation.length; index += 1) {
        const value = permutation[index] as number;
        const time = index + 1;
        yield frame(1, `Insert value ${value} at time ${time}.`, new Map(), { value, time });

        let carry = value;
        let row = 0;
        yield frame(2, `Set row = 0 and carry = ${carry}.`, new Map(), { value, time, row, carry });

        for (;;) {
            let rowValues = insertion[row];
            if (!rowValues) {
                rowValues = [];
                insertion[row] = rowValues;
            }
            let rowTimes = recording[row];
            if (!rowTimes) {
                rowTimes = [];
                recording[row] = rowTimes;
            }

            const bumpAt = rowValues.findIndex((entry) => entry > carry);
            yield frame(
                3,
                bumpAt === -1
                    ? `Row ${row} has no entry greater than ${carry}.`
                    : `Row ${row}: the first entry greater than ${carry} is ${rowValues[bumpAt]} at column ${bumpAt}.`,
                new Map([[`${row}-${bumpAt === -1 ? rowValues.length : bumpAt}`, "comparing"]]),
                { value, time, row, carry, bumpAt },
            );

            if (bumpAt === -1) {
                rowValues.push(carry);
                rowTimes.push(time);
                yield frame(
                    4,
                    `Append ${carry} to row ${row} and record time ${time}; this value is finished.`,
                    new Map([[`${row}-${rowValues.length - 1}`, "sorted"]]),
                    { value, time, row, carry, appended: true },
                );
                break;
            }

            const bumped = rowValues[bumpAt] as number;
            rowValues[bumpAt] = carry;
            carry = bumped;
            yield frame(
                5,
                `Bump ${bumped} out of row ${row} and carry it to row ${row + 1}.`,
                new Map([[`${row}-${bumpAt}`, "swapped"]]),
                { value, time, row, carry, bumped },
            );
            row += 1;
        }
    }

    const finalStates = new Map<string, EntityState>();
    insertion.forEach((rowValues, row) =>
        rowValues.forEach((_entry, col) => finalStates.set(`${row}-${col}`, "sorted")),
    );
    yield frame(
        6,
        `Done: shape ${shape().join(" + ")}; the first row gives increasing subsequence length ${insertion[0]?.length ?? 0}.`,
        finalStates,
        { complete: true },
    );
}

/** The Robinson-Schensted module. */
const module: AlgorithmModule = {
    id: "robinson-schensted",
    name: "Robinson-Schensted (RSK)",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { permutation: DEFAULT_PERMUTATION },
    visualType: "grid",
    run,
    pseudocode: [
        "start with empty insertion and recording tableaux",
        "for each value v of the permutation, with insertion time i",
        "set row = 0 and carry = v",
        "find the first entry in the current row greater than carry",
        "if none exists, append carry, record i, and finish this value",
        "otherwise swap carry with that entry, move to the next row, and repeat",
        "done: report the shape and the longest increasing subsequence length",
    ],
    education: {
        intuition:
            "Row insertion keeps every row sorted by placing a new value in the first slot it can beat and pushing the loser down. The bumped value repeats the process one row lower. The recording tableau timestamps each new cell, so P knows what was inserted and Q knows when.",
        invariants: [
            "Every row and every column of both tableaux is strictly increasing.",
            "P and Q always share the same shape.",
            "Q contains each insertion time 1..n exactly once.",
        ],
        correctness:
            "When carry is larger than every entry in a row it is appended, preserving that row's order. Otherwise it replaces the first larger entry, which is smaller than the entry to its right and larger than the entry to its left, so the row stays sorted; the bumped value is at least as large as everything above it in that column, so the column order is preserved when it moves down. Each insertion adds exactly one cell, and Q marks it with the insertion time. The row-bumping correspondence is a bijection between permutations and pairs of tableaux of the same shape. Schensted's theorem, refined by Greene, identifies the first row length with the longest increasing subsequence.",
        complexityRationale:
            "Each of n insertions walks at most n rows and scans at most n entries per row, so time is O(n^2). Two tableaux of at most n by n cells are stored, so space is O(n^2).",
        uses: [
            "Computing longest increasing and decreasing subsequences",
            "Sampling random Young tableaux and plane partitions",
            "Representation theory of the symmetric group and symmetric functions",
        ],
        references: [
            "Schensted, 'Longest increasing and decreasing subsequences', Canadian Journal of Mathematics, 1961",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1.4",
        ],
        workedExample:
            "For 3, 1, 4, 5, 2 the insertions build P = [[1, 2, 5], [3, 4]] with Q = [[1, 3, 4], [2, 5]]. The shape 3 + 2 gives an increasing subsequence of length 3, such as 1, 4, 5, and a decreasing subsequence of length 2, such as 3, 1.",
    },
};

export default module;
