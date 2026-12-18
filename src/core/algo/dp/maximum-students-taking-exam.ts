/**
 * maximum-students-taking-exam.ts - Maximum Students Taking Exam
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Seats are laid out on a grid, where "#" is broken and "." is usable. Place
 * as many students as possible so that no two sit next to each other, not even
 * diagonally. Row by row, a bitmask records who sits in the row:
 *
 *   best[mask] = max over prev of prev[prev] + popcount(mask)
 *
 * subject to mask having no adjacent bits and being compatible with prev.
 *
 * Why DP works: the only constraint between rows is the previous row's mask,
 * so the best score for each mask summarizes everything a later row needs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * 4^width) in the worst case
 *   Space: O(2^width)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Seated students are GREEN (sorted).
 *   - The mask being tested is BLUE (active).
 *   - Broken seats are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Masks never contain two horizontally adjacent bits.
 *   - A row only reads the row directly above it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Number of set bits in a mask. */
function popcount(mask: number): number {
    let count = 0;
    let bits = mask;
    while (bits > 0) {
        count += bits & 1;
        bits >>= 1;
    }
    return count;
}

/**
 * Build the seat grid.
 *
 * @param seats The seat rows as strings.
 * @param masks Row → occupied mask.
 * @param activeRow Row to paint with the active state (-1 for none).
 * @param activeState State for occupied seats in the active row.
 * @returns Cell entities for the grid layout.
 */
function makeSeats(
    seats: string[],
    masks: Map<number, number>,
    activeRow = -1,
    activeState: EntityState = "active",
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < seats.length; row += 1) {
        const line = seats[row] ?? "";
        const mask = masks.get(row) ?? 0;
        for (let col = 0; col < line.length; col += 1) {
            const ch = line[col] ?? ".";
            const occupied = ((mask >> col) & 1) === 1;
            const state: EntityState =
                ch === "#"
                    ? "error"
                    : occupied
                      ? row === activeRow
                          ? activeState
                          : "sorted"
                      : row === activeRow
                        ? "highlight"
                        : "unvisited";
            cells.push({
                id: `seat-${row}-${col}`,
                type: "cell" as const,
                label: ch === "#" ? "#" : occupied ? "S" : ".",
                value: ch === "#" ? 0 : occupied ? 1 : 0,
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

/**
 * The Maximum Students Taking Exam generator.
 *
 * @param input `{ seats }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seats?: string[] } | null) ?? {};
    const seats = (
        Array.isArray(task.seats) ? task.seats : ["#.####", ".#####", "#.####", "#####."]
    )
        .slice(0, 8)
        .map((line) => String(line).slice(0, 8));
    const rows = seats.length;
    const width = seats.reduce((max, line) => Math.max(max, line.length), 0);
    const limit = width === 0 ? 1 : 1 << width;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeSeats(seats, new Map()),
        edges: [],
        description: `Set up ${rows} rows of ${width} seats. prev[0] = 0, every other mask is unreachable.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, width },
    };
    step += 1;

    let prev = new Array<number>(limit).fill(-Infinity);
    prev[0] = 0;
    const parents: Array<Map<number, number>> = [];

    for (let row = 0; row < rows; row += 1) {
        const line = seats[row] ?? "";
        let broken = 0;
        for (let col = 0; col < line.length; col += 1) {
            if (line[col] === "#") broken |= 1 << col;
        }

        const display = new Map<number, number>();
        yield {
            stepNumber: step,
            entities: makeSeats(seats, display, row, "active"),
            edges: [],
            description: `Process row ${row}; broken mask is ${broken}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { row },
        };
        step += 1;

        const best = new Array<number>(limit).fill(-Infinity);
        const parent = new Map<number, number>();

        for (let mask = 0; mask < limit; mask += 1) {
            if ((mask & broken) !== 0) continue;
            if ((mask & (mask << 1)) !== 0) continue;

            display.set(row, mask);
            yield {
                stepNumber: step,
                entities: makeSeats(seats, new Map(display), row, "active"),
                edges: [],
                description: `Mask ${mask} (${popcount(mask)} students) has no adjacent seats and avoids broken seats.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { row, mask },
            };
            step += 1;

            for (let prevMask = 0; prevMask < limit; prevMask += 1) {
                const prevScore = prev[prevMask] ?? -Infinity;
                if (prevScore === -Infinity) continue;

                const compatible =
                    (mask & prevMask) === 0 &&
                    (mask & (prevMask << 1)) === 0 &&
                    (mask & (prevMask >> 1)) === 0;
                const shown = new Map<number, number>([
                    [row, mask],
                    [row - 1, prevMask],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeSeats(seats, shown, row, "active"),
                    edges: [],
                    description: compatible
                        ? `Mask ${mask} is compatible with ${prevMask} above.`
                        : `Mask ${mask} conflicts with ${prevMask}: same or adjacent column.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: { row, mask, prevMask, compatible },
                };
                step += 1;
                if (!compatible) continue;

                const candidate = prevScore + popcount(mask);
                yield {
                    stepNumber: step,
                    entities: makeSeats(seats, shown, row, "comparing"),
                    edges: [],
                    description: `Candidate ${prevScore} + ${popcount(mask)} = ${candidate}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { row, mask, candidate },
                };
                step += 1;

                if (candidate > (best[mask] ?? -Infinity)) {
                    best[mask] = candidate;
                    parent.set(mask, prevMask);
                    yield {
                        stepNumber: step,
                        entities: makeSeats(seats, shown, row, "sorted"),
                        edges: [],
                        description: `New best for mask ${mask}: ${candidate}.`,
                        codeLineNumber: 5,
                        layout: "grid",
                        meta: { row, mask, best: candidate },
                    };
                    step += 1;
                }
            }
        }

        parents.push(parent);
        prev = best;
    }

    let answer = 0;
    let bestMask = 0;
    for (let mask = 0; mask < limit; mask += 1) {
        const value = prev[mask] ?? -Infinity;
        if (value > answer) {
            answer = value;
            bestMask = mask;
        }
    }

    const chosen = new Map<number, number>();
    let trace = bestMask;
    for (let row = rows - 1; row >= 0; row -= 1) {
        chosen.set(row, trace);
        trace = parents[row]?.get(trace) ?? 0;
    }

    yield {
        stepNumber: step,
        entities: makeSeats(seats, chosen),
        edges: [],
        description: `Answer: ${answer} students can take the exam.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A seating plan is legal exactly when each row has no two adjacent students and consecutive rows do not put students in the same or neighboring columns. That makes the previous row's mask the only memory needed, so a bitmask DP over rows finds the maximum.",
        invariants: [
            "prev[mask] is the best number of students in all processed rows ending with that mask.",
            "Every stored mask has no horizontally adjacent bits.",
            "A transition is allowed only when masks are column-disjoint and not diagonally adjacent.",
        ],
        correctness:
            "Any legal plan restricted to the first r rows ends in some mask, and its score is at most prev[mask]. Conversely every DP transition extends a legal plan by one legal row. Induction on the row index shows the DP equals the optimum over each prefix, so the maximum of the last row is the global answer.",
        complexityRationale:
            "There are 2^width masks per row, and each valid mask scans at most 2^width previous masks, so one row costs O(4^width) and all rows cost O(rows * 4^width). Only one row of scores is kept, plus parent pointers, using O(2^width) space per row.",
        uses: [
            "Exam and theater seating with spacing rules",
            "Packing problems with local exclusion constraints",
            "A standard example of profile (broken-profile) DP",
        ],
        references: [
            "LeetCode 1349, Maximum Students Taking Exam",
            "Demaine et al., lecture notes on profile dynamic programming",
        ],
        workedExample:
            'On the 3x3 grid [".#.", "...", ".#."], row 0 can seat 2 students in columns 0 and 2. That blocks every seat of row 1, and row 2 can then seat 2 more, for a total of 4.',
    },
    id: "maximum-students-taking-exam",
    name: "Maximum Students Taking Exam",
    category: "dynamic-programming",
    complexity: { time: "O(rows \u00b7 4^width)", space: "O(2^width)" },
    defaultInput: { seats: ["#.####", ".#####", "#.####", "#####."] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up prev[mask] <- -infinity, prev[0] <- 0",
        "for each row of seats",
        "enumerate masks with no adjacent students and no broken seat",
        "require compatibility with the previous row: no same or adjacent column",
        "candidate <- prev[prevMask] + number of students in mask",
        "keep the best candidate for this row and mask",
        "answer <- maximum over masks in the last row",
    ],
};

export default module;
