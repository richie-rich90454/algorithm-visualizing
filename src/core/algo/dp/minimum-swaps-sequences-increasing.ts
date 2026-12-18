/**
 * minimum-swaps-sequences-increasing.ts - Minimum Swaps to Make Sequences Increasing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two arrays of equal length may be swapped at any index (exchange a[i] and
 * b[i]). Find the fewest swaps that make both arrays strictly increasing:
 *
 *   keep[i] = fewest swaps with no swap at i
 *   swap[i] = fewest swaps with a swap at i
 *
 * Why DP works: the decision at index i only depends on index i-1, and the two
 * states (swapped or not) capture everything the next index needs to know.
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
 *   - The index under study is YELLOW (comparing).
 *   - The previous index feeding the transition is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Both the natural order and the crossed order are tested each step.
 *   - Impossible states stay at infinity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

/**
 * Build a table of cell entities: rows are A, B, keep, and swap.
 *
 * @param a The first array.
 * @param b The second array.
 * @param keep Best swaps without swapping at each index.
 * @param swap Best swaps when swapping at each index.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities carrying row and column metadata.
 */
function makeCells(
    a: number[],
    b: number[],
    keep: number[],
    swap: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const rows = [a, b, keep, swap];
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        const values = rows[row];
        if (!values) {
            continue;
        }
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === INF ? "inf" : String(value),
                value: value === INF ? "inf" : value,
                state: states.get(`${row},${col}`) ?? "idle",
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
 * The Minimum Swaps to Make Sequences Increasing generator.
 *
 * @param input `{ a, b }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a = (Array.isArray(task.a) ? task.a : [1, 3, 5, 4]).slice(0, 60);
    const b = (Array.isArray(task.b) ? task.b : [1, 2, 3, 7]).slice(0, 60);
    const n = Math.min(a.length, b.length);
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([], [], [0], [0]),
            edges: [],
            description: "Empty sequences: no swaps needed.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { n: 0 },
        };
        return;
    }

    const keep: number[] = new Array<number>(n).fill(INF);
    const swap: number[] = new Array<number>(n).fill(INF);
    keep[0] = 0;
    swap[0] = 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, keep, swap),
        edges: [],
        description: `Index 0: keep[0] = 0 and swap[0] = 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            keep,
            swap,
            new Map<string, EntityState>([
                [`2,0`, "active"],
                [`3,0`, "active"],
            ]),
        ),
        edges: [],
        description:
            "keep[i] is the fewest swaps with no swap at i; swap[i] is the fewest with a swap at i.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    for (let i = 1; i < n; i += 1) {
        const prevA = a[i - 1] ?? 0;
        const prevB = b[i - 1] ?? 0;
        const curA = a[i] ?? 0;
        const curB = b[i] ?? 0;

        yield {
            stepNumber: step,
            entities: makeCells(
                a,
                b,
                keep,
                swap,
                new Map<string, EntityState>([
                    [`0,${i - 1}`, "active"],
                    [`1,${i - 1}`, "active"],
                    [`0,${i}`, "comparing"],
                    [`1,${i}`, "comparing"],
                ]),
            ),
            edges: [],
            description: `Index ${i}: keep[i] is the best with no swap here, swap[i] the best with a swap.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, i },
        };
        step += 1;

        if (prevA < curA && prevB < curB) {
            keep[i] = Math.min(keep[i] ?? INF, keep[i - 1] ?? INF);
            swap[i] = Math.min(swap[i] ?? INF, (swap[i - 1] ?? INF) + 1);
            yield {
                stepNumber: step,
                entities: makeCells(
                    a,
                    b,
                    keep,
                    swap,
                    new Map<string, EntityState>([
                        [`2,${i}`, "comparing"],
                        [`3,${i}`, "comparing"],
                    ]),
                ),
                edges: [],
                description: `Natural order holds: keep[${i}] = ${keep[i]}, swap[${i}] = ${swap[i]}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, i },
            };
            step += 1;
        }

        if (prevA < curB && prevB < curA) {
            keep[i] = Math.min(keep[i] ?? INF, swap[i - 1] ?? INF);
            swap[i] = Math.min(swap[i] ?? INF, (keep[i - 1] ?? INF) + 1);
            yield {
                stepNumber: step,
                entities: makeCells(
                    a,
                    b,
                    keep,
                    swap,
                    new Map<string, EntityState>([
                        [`2,${i}`, "comparing"],
                        [`3,${i}`, "comparing"],
                    ]),
                ),
                edges: [],
                description: `Crossed order holds: keep[${i}] = ${keep[i]}, swap[${i}] = ${swap[i]}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { n, i },
            };
            step += 1;
        }
    }

    const answer = Math.min(keep[n - 1] ?? INF, swap[n - 1] ?? INF);
    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            keep,
            swap,
            new Map<string, EntityState>([
                [`2,${n - 1}`, "sorted"],
                [`3,${n - 1}`, "sorted"],
            ]),
        ),
        edges: [],
        description: `Answer: the fewest swaps is ${answer === INF ? "impossible" : answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, answer: answer === INF ? "impossible" : answer },
    };
}

/** The Minimum Swaps module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "At each index you either swap the pair or leave it. Whether the arrays stay increasing depends only on the previous index, so two states suffice: the best cost ending without a swap and the best cost ending with one. Each index tries the natural continuation and the crossed continuation.",
        invariants: [
            "keep[i] is the fewest swaps making both prefixes strictly increasing with no swap at i.",
            "swap[i] is the fewest swaps making both prefixes strictly increasing with a swap at i.",
            "Unreachable states stay at infinity.",
        ],
        correctness:
            "Any valid assignment of swaps for the prefix ending at i either swaps index i or not. The last decision is legal exactly when the natural or the crossed ordering with i-1 holds, and each case reads the matching previous state. Trying both cases and taking the minimum covers all valid assignments, so the final minimum is optimal.",
        complexityRationale:
            "Each index performs a constant number of comparisons and updates, giving O(n) time. The two state arrays use O(n) space.",
        uses: [
            "Repairing two nearly sorted sequences",
            "Constraint satisfaction with local swaps",
            "A compact two-state dynamic program",
        ],
        references: [
            "LeetCode problem 801, Minimum Swaps To Make Sequences Increasing",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "For A = [1,3,5,4] and B = [1,2,3,7], swapping index 3 turns A into [1,3,5,7] and B into [1,2,3,4], both increasing, so the answer is 1.",
    },
    id: "minimum-swaps-sequences-increasing",
    name: "Minimum Swaps to Make Sequences Increasing",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { a: [1, 3, 5, 4], b: [1, 2, 3, 7] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up keep[0] <- 0 and swap[0] <- 1",
        "keep[i] is the fewest swaps with no swap at i, swap[i] with a swap at i",
        "for i <- 1 to n-1 compare index i with index i-1",
        "if both arrays rise in order, keep[i] <- min(keep[i], keep[i-1]) and swap[i] <- min(swap[i], swap[i-1] + 1)",
        "if the crossed order holds, keep[i] <- min(keep[i], swap[i-1]) and swap[i] <- min(swap[i], keep[i-1] + 1)",
        "answer <- min(keep[n-1], swap[n-1])",
    ],
};

export default module;
