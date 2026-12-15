/**
 * fishburn-numbers.ts - Fishburn Numbers by Counting Ascent Sequences
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An ascent sequence of length n is a sequence a_1..a_n with a_1 = 0 and
 *
 *   a_i <= 1 + asc(a_1, ..., a_{i-1})
 *
 * where asc counts the positions j with a_j < a_{j+1}. The Fishburn number
 * F(n) counts the ascent sequences of length n: 1, 2, 5, 15, 53, 217, ...
 * The DP keeps a table indexed by the last value and the running ascent count,
 * so extending the sequence only needs those two pieces of state.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) over positions, states, and candidate values
 *   Space: O(n^2) for the two count tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are ascent counts and columns are last values.
 *   - A nonzero state is GREEN (sorted); empty states stay grey (idle).
 *   - The position being extended is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The next value is bounded by the ascent count, not by the last value.
 *   - F(n) also counts interval orders, Stoimenow matchings, and more.
 *   - The table total after position n is exactly F(n).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    table: number[][],
    activeColumn: number,
    activeRow: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let asc = 0; asc < table.length; asc += 1) {
        const row = table[asc];
        if (!row) continue;
        for (let last = 0; last < row.length; last += 1) {
            const value = row[last] ?? 0;
            let state: EntityState = value > 0 ? "sorted" : "idle";
            if (asc === activeRow && last === activeColumn) state = "comparing";
            cells.push({
                id: `cell-${asc}-${last}`,
                type: "cell",
                label: value > 0 ? String(value) : "",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { asc, last },
            });
        }
    }
    return cells;
}

function total(table: number[][]): number {
    let sum = 0;
    for (const row of table) for (const value of row) sum += value;
    return sum;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { length?: number } | null) ?? {};
    const n =
        Number.isInteger(task.length) && (task.length ?? 0) >= 2 && (task.length ?? 0) <= 9
            ? (task.length as number)
            : 6;
    const size = n + 1;

    let table: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    (table[0] as number[])[0] = 1;
    const totals: number[] = [1];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, 0, 0),
        edges: [],
        description: "Start with the single ascent sequence [0].",
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, position: 1, total: 1 },
    };
    step += 1;

    for (let position = 2; position <= n; position += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(table, -1, -1),
            edges: [],
            description: `Extend every sequence to position ${position}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, position },
        };
        step += 1;

        const maxAsc = position - 1;
        yield {
            stepNumber: step,
            entities: makeCells(table, -1, maxAsc - 1),
            edges: [],
            description: `At this position the ascent count is at most ${
                maxAsc - 1
            }, so values 0 through ${maxAsc} are allowed.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, position, allowed: maxAsc },
        };
        step += 1;

        const next: number[][] = Array.from({ length: size }, () =>
            new Array<number>(size).fill(0),
        );
        let ascentTransfer = false;
        for (let last = 0; last < size; last += 1) {
            for (let asc = 0; asc < size; asc += 1) {
                const ways = table[last]?.[asc] ?? 0;
                if (ways === 0) continue;
                for (let value = 0; value <= asc + 1 && value < size; value += 1) {
                    const grown = value > last ? 1 : 0;
                    if (grown === 1) ascentTransfer = true;
                    const nextAsc = asc + grown;
                    if (nextAsc >= size) continue;
                    (next[value] as number[])[nextAsc] =
                        ((next[value] as number[])[nextAsc] ?? 0) + ways;
                }
            }
        }
        yield {
            stepNumber: step,
            entities: makeCells(table, -1, -1),
            edges: [],
            description: ascentTransfer
                ? "A value larger than the last one raises the ascent count by one."
                : "No value can exceed the last one yet, so the ascent count is unchanged.",
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, position, ascentTransfer },
        };
        step += 1;

        table = next;
        const sum = total(table);
        totals.push(sum);
        yield {
            stepNumber: step,
            entities: makeCells(table, -1, -1),
            edges: [],
            description: `After position ${position}: ${sum} ascent sequences.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, position, total: sum },
        };
        step += 1;
    }

    const answer = totals[totals.length - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(table, -1, -1),
        edges: [],
        description: `The table totals to the Fishburn number F(${n}) = ${answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, answer },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(table, -1, -1),
        edges: [],
        description: `Done: ${answer} ascent sequences of length ${n}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { n, answer },
    };
}

const module: AlgorithmModule = {
    id: "fishburn-numbers",
    name: "Fishburn Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { length: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the single ascent sequence [0]",
        "for each new position i from 2 to n",
        "the next value may be 0 through ascents + 1",
        "if the value exceeds the last one, the ascent count grows by one",
        "add the ways to the state (value, ascents)",
        "sum every state to get the Fishburn number F(n)",
        "done: F(n) ascent sequences",
    ],
    education: {
        intuition:
            "Ascent sequences look like they need the whole prefix, but the rule only asks for one number: how many ascents the prefix has. So a state can be just the last value and the ascent count. Each new value either stays at or below the last one, leaving the ascent count alone, or exceeds it and raises the count by one.",
        invariants: [
            "Every counted sequence obeys a_i <= asc(prefix) + 1.",
            "The table entry (last, asc) counts sequences with that last value and ascent count.",
            "The table total after position i is the number of valid length-i ascent sequences.",
        ],
        correctness:
            "Every valid length-(i-1) sequence is extended by exactly the values 0..asc+1, and each choice produces a distinct length-i sequence with a determined new last value and ascent count. Conversely every length-i ascent sequence restricts to a unique length-(i-1) sequence, so the transitions are a bijection between (sequence, next value) pairs and extended sequences. Summing the table after n steps therefore counts each ascent sequence once, which is the definition of F(n).",
        complexityRationale:
            "There are O(n^2) states (last value and ascent count), each trying O(n) next values, over n positions, giving O(n^3) time. Two O(n^2) tables are kept, so space is O(n^2).",
        uses: [
            "Counting interval orders and Stoimenow matchings",
            "Enumerating ascent sequences in combinatorics",
            "A compact example of state compression in DP",
        ],
        references: [
            "Fishburn, Interval Orders and Interval Graphs, 1985",
            "Bousquet-Mélou, Claesson, Dukes, and Kitaev, (2+2)-free posets, ascent sequences and pattern avoiding permutations, 2010",
            "OEIS A022493, Fishburn numbers",
        ],
        workedExample:
            "For length 3 the ascent sequences are 000, 001, 010, 011, 012, so F(3) = 5. For length 6 the DP totals 217.",
    },
};

export default module;
