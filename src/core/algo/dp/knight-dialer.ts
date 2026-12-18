/**
 * knight-dialer.ts – Layered Walk Counting (Knight Dialer)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chess knight hops on a phone keypad. How many distinct digit sequences of
 * length n can it dial? The knight's legal hops form a fixed graph:
 *
 *   0 – 4, 6      1 – 6, 8      2 – 7, 9      3 – 4, 8      4 – 0, 3, 9
 *   5 – (none)    6 – 0, 1, 7   7 – 2, 6      8 – 1, 3      9 – 2, 4
 *
 * This is counting walks on a graph, which is a layered DP:
 *
 *   dp[1][d]   = 1                                  for every digit d
 *   dp[s][d]   = Σ dp[s-1][e]  over neighbors e of d
 *   answer     = Σ dp[n][d]
 *
 * The 5 is isolated, so every sequence that would end on a 5 of length > 1
 * has zero ways – a nice check that the transition sum is really per-neighbor.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 10) = O(n)
 *   Space: O(n · 10) for the table (O(10) with rolling rows)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are sequence length, columns are the ten digits.
 *   - The digit being resolved is YELLOW (comparing).
 *   - Its predecessor digits are PINK (highlight).
 *   - The final row is summed into the answer.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The row sums are 10, 20, 46, 104, 240, ... for n = 1, 2, 3, ...
 *   - The recurrence is a matrix–vector product with the keypad adjacency
 *     matrix, so it can also be exponentiated for huge n.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Knight-move neighbors on the standard phone keypad. */
const NEIGHBORS: number[][] = [
    [4, 6],
    [6, 8],
    [7, 9],
    [4, 8],
    [0, 3, 9],
    [],
    [0, 1, 7],
    [2, 6],
    [1, 3],
    [2, 4],
];

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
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
 * The Knight Dialer generator.
 *
 * @param input `{ digits }` – dialed sequence length.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { digits?: number } | null) ?? {};
    const requested = task.digits ?? 4;
    // shortcut: every row copies the whole table into cells, cap the length
    const digits = Number.isFinite(requested)
        ? Math.min(30, Math.max(0, Math.floor(requested)))
        : 4;
    let step = 0;

    if (digits === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "A length-0 dial has no sequences.",
            codeLineNumber: 7,
            layout: "grid",
            meta: { answer: 0 },
        };
        return;
    }

    const dp: number[][] = Array.from({ length: digits }, () => new Array<number>(10).fill(0));
    for (let d = 0; d < 10; d += 1) {
        dp[0]![d] = 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Knight dialer for sequences of length ${digits}: every single digit is a valid start.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { digits },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map([[`0,0`, "highlight"]])),
        edges: [],
        description: "dp[step][d] counts dial sequences of length step + 1 that end on digit d.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { digits },
    };
    step += 1;

    for (let s = 1; s < digits; s += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[`${s},0`, "comparing"]])),
            edges: [],
            description: `Compute row ${s} from row ${s - 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { step: s },
        };
        step += 1;

        for (let d = 0; d < 10; d += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[`${s},${d}`, "comparing"]])),
                edges: [],
                description: `Resolve digit ${d}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { step: s, digit: d },
            };
            step += 1;

            const sources = NEIGHBORS[d] as number[];
            if (sources.length === 0) {
                dp[s]![d] = 0;
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map([[`${s},${d}`, "error"]])),
                    edges: [],
                    description: `Digit 5 has no knight moves, so dp[${s}][5] = 0.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { step: s, digit: d },
                };
                step += 1;
                continue;
            }

            let total = 0;
            for (const source of sources) {
                total += dp[s - 1]?.[source] ?? 0;
            }
            dp[s]![d] = total;

            const states = new Map<string, EntityState>([[`${s},${d}`, "active"]]);
            for (const source of sources) {
                states.set(`${s - 1},${source}`, "highlight");
            }
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `dp[${s}][${d}] = ${sources.map((source) => `dp[${s - 1}][${source}]`).join(" + ")} = ${total}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { step: s, digit: d, total },
            };
            step += 1;
        }
    }

    const lastRow = dp[digits - 1] ?? [];
    const answer = lastRow.reduce((sum, value) => sum + value, 0);

    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map(
                lastRow.map((_, d) => [`${digits - 1},${d}`, "sorted"] as [string, EntityState]),
            ),
        ),
        edges: [],
        description: `Sum the final row: ${lastRow.join(" + ")} = ${answer}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map(
                lastRow.map((_, d) => [`${digits - 1},${d}`, "sorted"] as [string, EntityState]),
            ),
        ),
        edges: [],
        description: `Answer: ${answer} distinct knight-dial sequences of length ${digits}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer },
    };
}

/** The Knight Dialer module, registered with the engine. */
const module: AlgorithmModule = {
    id: "knight-dialer",
    name: "Knight Dialer",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { digits: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][d] <- 1 for every digit d on the keypad",
        "dp[step][d] counts dial sequences of length step + 1 ending on digit d",
        "for each length step from 1 to digits - 1",
        "for each digit d",
        "dp[step][d] <- sum of dp[step-1][neighbor] over knight-move neighbors",
        "the digit 5 has no knight-move neighbors, so it contributes 0",
        "total <- sum of dp[digits-1][d] over all digits",
        "answer <- total distinct dial sequences",
    ],
    education: {
        intuition:
            "A dial sequence is a walk on the keypad graph where each hop is a knight move. Counting walks of a fixed length is a layered DP: the number ending on a digit is the sum of the counts on all digits a knight could have jumped from. Isolated keys like 5 simply have no predecessors.",
        invariants: [
            "dp[s][d] counts exactly the length s+1 walks that end at d.",
            "Every walk is counted once by its last hop.",
            "Digit 5 has no neighbors, so its count is zero for every length greater than 1.",
        ],
        correctness:
            "A walk of length s+1 ending at d is a walk of length s ending at some neighbor e of d, followed by the hop e → d. These cases are disjoint and exhaustive, so summing dp[s-1][e] over neighbors gives the exact count. Induction on s establishes every entry, and summing the last row counts all walks regardless of endpoint.",
        complexityRationale:
            "Each of the n rows has ten entries, and each entry sums at most four neighbors, so the work is O(n) with a constant factor of 10. The full table is O(n·10) space; keeping two rows reduces it to O(10).",
        uses: [
            "Counting password and PIN patterns under a movement constraint",
            "Counting walks in a small graph, the iterative form of matrix exponentiation",
            "A clean testbed for state-machine DP",
        ],
        references: [
            "LeetCode 935, 'Knight Dialer'",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6 (DP on paths)",
        ],
        workedExample:
            "For n = 3: the first hop has 20 directed edges, and the second hop adds 26 more, giving rows 10, 20, 46 with total 46. The 5 stays at zero from the second row onward because no knight can land on it.",
    },
};

export default module;
