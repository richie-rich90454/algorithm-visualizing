/**
 * student-attendance-record-ii.ts - Student Attendance Record II
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts length-n attendance records over the symbols P (present), A (absent),
 * and L (late) that contain at most one A and never three consecutive L's.
 *
 * The DP tracks six states: whether an A has been used (0 or 1) and how many
 * L's trail the record (0, 1, or 2). Appending P keeps the state, appending A
 * is allowed only while no A was used and moves to (1, 0), and appending L
 * moves to a longer late run unless the run is already 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per state, labeled with its name and current count.
 *   - States that receive flow are BLUE (active).
 *   - The state being transitioned is YELLOW (comparing).
 *   - States that cannot take another L are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The six counts always sum to the number of valid prefixes processed.
 *   - A state with trailing run 2 has no L transition, which enforces the
 *     three-in-a-row ban.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;
const STATES = ["A0 L0", "A0 L1", "A0 L2", "A1 L0", "A1 L1", "A1 L2"] as const;

/**
 * Build bars for the six state counts.
 *
 * @param counts Counts in state order.
 * @param states Optional index -> state overrides.
 * @returns Bar entities.
 */
function makeBars(counts: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return counts.map((count, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${STATES[index] ?? "?"}: ${count}`,
        value: count,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, name: STATES[index] ?? "?" },
    }));
}

/**
 * The attendance record counter.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const raw = Math.trunc(task.n ?? 8);
    const n = Number.isFinite(raw) ? Math.max(0, Math.min(12, raw)) : 8;
    let counts = [1, 0, 0, 0, 0, 0];
    let step = 0;

    const frame = (
        line: number,
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(
        0,
        counts,
        new Map([[0, "sorted"]]),
        "Set up: the empty record is in state A0 L0.",
        {
            n,
        },
    );

    for (let pos = 1; pos <= n; pos += 1) {
        yield frame(
            3,
            counts,
            new Map(),
            `Position ${pos} of ${n}: append one symbol to every valid prefix.`,
            { pos },
        );
        const next = new Array<number>(6).fill(0);

        next[0] = ((counts[0] ?? 0) + (counts[1] ?? 0) + (counts[2] ?? 0)) % MOD;
        next[3] = ((counts[3] ?? 0) + (counts[4] ?? 0) + (counts[5] ?? 0)) % MOD;
        yield frame(
            2,
            counts,
            new Map([
                [0, "active"],
                [1, "active"],
                [2, "active"],
                [3, "active"],
                [4, "active"],
                [5, "active"],
            ]),
            "Append P: the trailing late run resets to 0 and the A flag is kept.",
            { pos },
        );

        next[3] = ((next[3] ?? 0) + (counts[0] ?? 0) + (counts[1] ?? 0) + (counts[2] ?? 0)) % MOD;
        yield frame(
            1,
            counts,
            new Map([
                [0, "comparing"],
                [1, "comparing"],
                [2, "comparing"],
                [3, "active"],
            ]),
            "Append A: states without a prior A move to A1 L0.",
            { pos },
        );

        next[1] = ((next[1] ?? 0) + (counts[0] ?? 0)) % MOD;
        next[2] = ((next[2] ?? 0) + (counts[1] ?? 0)) % MOD;
        next[4] = ((next[4] ?? 0) + (counts[3] ?? 0)) % MOD;
        next[5] = ((next[5] ?? 0) + (counts[4] ?? 0)) % MOD;
        yield frame(
            4,
            counts,
            new Map([
                [0, "comparing"],
                [1, "active"],
                [1, "comparing"],
                [3, "comparing"],
                [4, "active"],
            ]),
            "Append L: trailing late runs grow from 0 to 1 and from 1 to 2.",
            { pos },
        );

        const blocked = (counts[2] ?? 0) + (counts[5] ?? 0);
        yield frame(
            5,
            counts,
            new Map([
                [2, "error"],
                [5, "error"],
            ]),
            `${blocked} prefix(es) already end in LL and cannot take another L.`,
            { pos, blocked },
        );

        counts = next.map((value) => value % MOD);
        yield frame(
            6,
            counts,
            new Map(),
            `After position ${pos}: ${counts.reduce((a, b) => a + b, 0) % MOD} valid prefixes.`,
            {
                pos,
                total: counts.reduce((a, b) => a + b, 0) % MOD,
            },
        );
    }

    const answer = counts.reduce((a, b) => a + b, 0) % MOD;
    yield frame(
        7,
        counts,
        new Map(STATES.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done: ${answer} attendance records of length ${n}.`,
        { n, answer },
    );
}

/** The attendance record module, registered with the engine. */
const module: AlgorithmModule = {
    id: "student-attendance-record-ii",
    name: "Student Attendance Record II",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { n: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "set up counts <- {A0 L0: 1}, every other state 0",
        "append A: states with no A yet move to A1 L0",
        "append P: the trailing L run resets to 0 and the A flag is kept",
        "for pos <- 1 to n",
        "append L: states with trailing L < 2 move to trailing L + 1",
        "states already trailing L = 2 cannot take another L",
        "replace counts with the next totals",
        "done: the sum of all state counts is the number of valid records",
    ],
    education: {
        intuition:
            "The rules only care about two facts of a prefix: whether an A was already used and how many L's are at the end. Those two facts form six states, so counting records becomes counting paths through a tiny automaton, one symbol at a time.",
        invariants: [
            "counts[s] is the number of valid prefixes of the current length in state s.",
            "No state ever holds a prefix with two A's or three trailing L's.",
            "The six counts sum to the number of valid prefixes of the current length.",
        ],
        correctness:
            "Every valid record is a valid prefix followed by one symbol. Appending P keeps the state, appending A is legal exactly when no A was used, and appending L is legal exactly when the trailing run is shorter than 2. The transition therefore lists every legal extension once, so by induction the counts describe exactly the valid records of length n.",
        complexityRationale:
            "Each of the n positions updates six constant-size states, so time is O(n). Only the current and next count vectors are stored, so space is O(1).",
        uses: [
            "Counting strings that avoid forbidden patterns",
            "Modeling small automata with matrix-style DP",
            "Teaching state design for constraint counting",
        ],
        references: [
            "LeetCode problem 552, Student Attendance Record II",
            "Sipser, Introduction to the Theory of Computation, finite automata",
        ],
        workedExample:
            "For n = 1 the six states after one symbol hold P in A0 L0, A in A1 L0, and L in A0 L1, so the answer is 3. For n = 2 the answer grows to 8 because only the records AA and LL are invalid.",
    },
};

export default module;
