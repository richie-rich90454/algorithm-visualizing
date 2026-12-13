/**
 * minimum-number-of-moves-to-seat-everyone.ts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Seats and students sit on integer positions along a line. Moving a student
 * one position costs one move, and each seat holds one student. Sorting both
 * lists and pairing them in order is optimal: if two pairs crossed, swapping
 * their students would not increase the total distance, because on a line the
 * sum of absolute differences is minimized by order-preserving matching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - sorting both lists dominates
 *   Space: O(n) - the sorted copies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top row holds seats, the bottom row holds students.
 *   - The pair being matched is YELLOW (comparing).
 *   - Matched pairs turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The answer is the sum of |seats[i] - students[i]| after sorting.
 *   - The answer is 0 when every student already sits on a seat.
 *   - Only the shorter list's entries are paired if the lists differ in length.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SeatInput {
    seats: number[];
    students: number[];
}

const DEFAULT_INPUT: SeatInput = { seats: [3, 1, 5], students: [2, 7, 4] };

function readInput(input: unknown): SeatInput {
    if (input && typeof input === "object") {
        const candidate = input as Partial<SeatInput>;
        if (Array.isArray(candidate.seats) && Array.isArray(candidate.students)) {
            const seats = candidate.seats
                .filter(
                    (value): value is number => typeof value === "number" && Number.isFinite(value),
                )
                .map((value) => Math.trunc(value));
            const students = candidate.students
                .filter(
                    (value): value is number => typeof value === "number" && Number.isFinite(value),
                )
                .map((value) => Math.trunc(value));
            const length = Math.min(seats.length, students.length);
            return { seats: seats.slice(0, length), students: students.slice(0, length) };
        }
    }
    return { seats: [...DEFAULT_INPUT.seats], students: [...DEFAULT_INPUT.students] };
}

function makeCells(
    seats: number[],
    students: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const pushRow = (values: number[], row: number, prefix: string): void => {
        values.forEach((value, col) => {
            const id = `${prefix}-${col}`;
            cells.push({
                id,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(id) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    };
    pushRow(seats, 0, "seat");
    pushRow(students, 1, "student");
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { seats, students } = readInput(input);
    const sortedSeats = [...seats].sort((a, b) => a - b);
    const sortedStudents = [...students].sort((a, b) => a - b);
    let moves = 0;
    let pair = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(sortedSeats, sortedStudents, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { moves, pair, n: sortedSeats.length, ...extra },
    });

    // The first frame shows the input in its original order.
    const initial: VisualFrame = {
        stepNumber: step,
        entities: makeCells(seats, students),
        edges: [],
        description: "Start with the seat positions and the student positions.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { moves, pair, n: seats.length },
    };
    yield initial;
    step += 1;

    yield frame(
        `Seats sorted: [${sortedSeats.join(", ")}].`,
        1,
        new Map(sortedSeats.map((_, col) => [`seat-${col}`, "sorted"] as [string, EntityState])),
    );
    step += 1;

    yield frame(
        `Students sorted: [${sortedStudents.join(", ")}].`,
        2,
        new Map([
            ...sortedSeats.map((_, col) => [`seat-${col}`, "sorted"] as [string, EntityState]),
            ...sortedStudents.map(
                (_, col) => [`student-${col}`, "sorted"] as [string, EntityState],
            ),
        ]),
    );
    step += 1;

    for (let i = 0; i < sortedSeats.length; i += 1) {
        pair = i;
        const seat = sortedSeats[i] ?? 0;
        const student = sortedStudents[i] ?? 0;
        const distance = Math.abs(seat - student);

        yield frame(
            `Pair seat ${seat} with student ${student}; they are ${distance} position(s) apart.`,
            3,
            new Map<string, EntityState>([
                [`seat-${i}`, "comparing"],
                [`student-${i}`, "comparing"],
            ]),
            { distance },
        );
        step += 1;

        moves += distance;
        yield frame(
            `Add ${distance}; the total is now ${moves} move(s).`,
            4,
            new Map<string, EntityState>([
                [`seat-${i}`, "sorted"],
                [`student-${i}`, "sorted"],
            ]),
            { distance },
        );
        step += 1;
    }

    const all = new Map<string, EntityState>();
    sortedSeats.forEach((_, col) => {
        all.set(`seat-${col}`, "sorted");
        all.set(`student-${col}`, "sorted");
    });
    yield frame(`Done: ${moves} move(s) seat every student.`, 5, all);
}

const module: AlgorithmModule = {
    id: "minimum-number-of-moves-to-seat-everyone",
    name: "Minimum Number of Moves to Seat Everyone",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "read the seat positions and the student positions",
        "sort the seats from left to right",
        "sort the students from left to right",
        "pair the i-th seat with the i-th student",
        "add the distance of each pair to the moves",
        "done: report the total moves",
    ],
    education: {
        intuition:
            "On a line, two students whose destinations cross can be uncrossed without paying more: the outer pair's total distance is at least the non-crossing total. So some optimal matching keeps both lists in order, and the sorted pairing is that matching.",
        invariants: [
            "Before pair i, the first i pairs are fixed and the remaining seats and students are the sorted suffixes.",
            "moves is the sum of distances of the fixed pairs.",
            "Both displayed rows are sorted.",
        ],
        correctness:
            "Take any optimal matching and suppose seats a < b are matched to students y < x respectively (a crossing). The non-crossing matching a->x, b->y changes the cost by |a-x| + |b-y| - (|a-y| + |b-x|), which is at most 0 by the rearrangement inequality for absolute values. Repeatedly uncrossing yields an order-preserving matching with no larger cost. The sorted pairing is the only order-preserving bijection, so it is optimal.",
        complexityRationale:
            "Sorting two lists of n numbers costs O(n log n). The pairing loop is O(n). The sorted copies take O(n) space.",
        uses: [
            "Assigning requests to nearby servers or parking spots",
            "Matching jobs to machines when travel cost is linear",
            "Teaching uncrossing and exchange arguments",
        ],
        references: [
            "LeetCode 2037, Minimum Number of Moves to Seat Everyone",
            "Hardy, Littlewood, and Polya, Inequalities (rearrangement inequality)",
        ],
        workedExample:
            "Seats [3, 1, 5] and students [2, 7, 4] sort to [1, 3, 5] and [2, 4, 7]. The distances are |1-2| = 1, |3-4| = 1, and |5-7| = 2, for a total of 4 moves.",
    },
};

export default module;
