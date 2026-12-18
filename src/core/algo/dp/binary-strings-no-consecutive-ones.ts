/**
 * binary-strings-no-consecutive-ones.ts - Binary Strings with No Consecutive Ones
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the binary strings of length n that contain no two adjacent 1s.
 * Split the count by the last bit:
 *
 *   zero[i] = zero[i-1] + one[i-1]   (append 0 to anything)
 *   one[i]  = zero[i-1]              (append 1 only after a 0)
 *
 * The answer is zero[n] + one[n].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 tracks strings ending in 0; row 1 tracks strings ending in 1.
 *   - Columns are lengths 1 through n.
 *   - The column being built is YELLOW (comparing); finished entries are
 *     GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The counts follow a Fibonacci recurrence shifted by two.
 *   - Appending a 1 is only legal after a 0, which is what the recurrence
 *     encodes.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, length: col + 1 },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = Number.isInteger(task.n) && (task.n ?? 0) > 0 ? (task.n as number) : 6;
    const n = Math.min(32, requested);
    let step = 0;
    const zero: number[] = new Array<number>(n).fill(0);
    const one: number[] = new Array<number>(n).fill(0);
    zero[0] = 1;
    one[0] = 1;
    const show = () => [zero.slice(), one.slice()];
    yield {
        stepNumber: step,
        entities: makeCells(
            show(),
            new Map<string, EntityState>([
                ["0,0", "sorted"],
                ["1,0", "sorted"],
            ]),
        ),
        edges: [],
        description: "Length 1: the strings 0 and 1, one ending in each bit.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, rows: 2, cols: n },
    };
    step += 1;
    for (let i = 1; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(show(), new Map<string, EntityState>([[`0,${i}`, "active"]])),
            edges: [],
            description: `Build length ${i + 1} from length ${i}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, i },
        };
        step += 1;
        zero[i] = (zero[i - 1] ?? 0) + (one[i - 1] ?? 0);
        yield {
            stepNumber: step,
            entities: makeCells(show(), new Map<string, EntityState>([[`0,${i}`, "comparing"]])),
            edges: [],
            description: `zero[${i + 1}] = zero[${i}] + one[${i}] = ${zero[i]}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, i },
        };
        step += 1;
        one[i] = zero[i - 1] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(show(), new Map<string, EntityState>([[`1,${i}`, "comparing"]])),
            edges: [],
            description: `one[${i + 1}] = zero[${i}] = ${one[i]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, i },
        };
        step += 1;
    }
    const answer = (zero[n - 1] ?? 0) + (one[n - 1] ?? 0);
    yield {
        stepNumber: step,
        entities: makeCells(
            show(),
            new Map<string, EntityState>([
                [`0,${n - 1}`, "sorted"],
                [`1,${n - 1}`, "sorted"],
            ]),
        ),
        edges: [],
        description: `Total for length ${n}: ${zero[n - 1]} + ${one[n - 1]} = ${answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, answer },
    };
}

const module: AlgorithmModule = {
    id: "binary-strings-no-consecutive-ones",
    name: "Binary Strings with No Consecutive Ones",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up zero[1] <- 1 and one[1] <- 1",
        "for length i from 2 to n",
        "zero[i] <- zero[i-1] + one[i-1]",
        "one[i] <- zero[i-1]",
        "answer <- zero[n] + one[n]",
    ],
    education: {
        intuition:
            "Every valid string of length i ends in either 0 or 1. A trailing 0 may follow anything, so its count is the total for length i-1. A trailing 1 may only follow a 0, so its count is just the number of length i-1 strings ending in 0.",
        invariants: [
            "zero[i] counts valid length-i strings ending in 0.",
            "one[i] counts valid length-i strings ending in 1.",
            "No counted string contains two adjacent 1s.",
        ],
        correctness:
            "Each valid length-i string is formed by appending one bit to a valid length-(i-1) string. Appending 0 is always allowed and maps to every previous string, while appending 1 is allowed exactly when the previous string ended in 0. These cases are disjoint and exhaustive, so the two recurrences count every valid string once. Summing the two classes gives the total.",
        complexityRationale:
            "Each length is processed once with constant work, so time is O(n). Storing both count arrays gives O(n) space, which shrinks to O(1) if only the last column is kept.",
        uses: [
            "Counting binary codes with a forbidden run of bits",
            "Modeling sequences with a no-repeat constraint on one symbol",
            "A gentle introduction to state-based counting DP",
        ],
        references: [
            "Fibonacci number, OEIS A000045 (shifted counts)",
            "Rosen, Discrete Mathematics and Its Applications, recurrence relations",
        ],
        workedExample:
            "For n = 6 the counts are 2, 3, 5, 8, 13, 21, matching Fibonacci numbers shifted by two. The answer is 21.",
    },
};

export default module;
