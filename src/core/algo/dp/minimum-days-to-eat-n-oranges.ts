/**
 * minimum-days-to-eat-n-oranges.ts - Minimum Number of Days to Eat N Oranges
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Starting with n oranges, each day you may:
 *   - eat exactly 1 orange, or
 *   - if n is divisible by 2, eat n / 2 oranges, or
 *   - if n is divisible by 3, eat 2n / 3 oranges (leaving n / 3).
 * Find the minimum number of days to finish every orange.
 *
 * The recurrence is a shortest-path dynamic program with memoization:
 *
 *   days(0) = 0
 *   days(n) = 1 + min( days(n - 1),
 *                      days(n / 2)  if n is even,
 *                      days(n / 3)  if n is divisible by 3 )
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) memoized states for this bounded n
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are memo entries sorted by n, with their day count.
 *   - The state being expanded is YELLOW (comparing).
 *   - Subproblems it calls are BLUE (active).
 *   - A memoized optimum is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - days is nondecreasing in n.
 *   - Every move strictly decreases the orange count.
 *   - Eating 2n/3 leaves exactly n/3 oranges.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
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
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * Memoized shortest-path recurrence over orange counts.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Math.max(0, Math.min(60, Math.floor(Number(task.n ?? 10)) || 0));
    const memo = new Map<number, number>([[0, 0]]);
    let step = 0;

    const frame = (
        line: number,
        value: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const keys = [...memo.keys()].sort((a, b) => a - b);
        const matrix: Array<Array<number | string>> = [["n", "days"]];
        for (const key of keys) matrix.push([key, memo.get(key) ?? 0]);
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, value, ...meta },
        };
    };

    yield frame(0, n, new Map([["0,1", "active"]]), `Memo starts with days(0) = 0; solve for ${n} oranges.`);

    const solve = function* (value: number): Generator<VisualFrame, number, unknown> {
        const cached = memo.get(value);
        if (cached !== undefined) return cached;

        yield frame(
            1,
            value,
            new Map([["0,1", "comparing"]]),
            `Try eating one orange: days(${value}) <= 1 + days(${value - 1}).`,
            { candidate: 1 },
        );
        let best = 1 + (yield* solve(value - 1));

        if (value % 2 === 0) {
            yield frame(
                2,
                value,
                new Map(),
                `${value} is even: try 1 + days(${value / 2}) by eating ${value / 2} oranges.`,
                { half: value / 2 },
            );
            best = Math.min(best, 1 + (yield* solve(value / 2)));
        }

        if (value % 3 === 0) {
            yield frame(
                3,
                value,
                new Map(),
                `${value} is divisible by 3: try 1 + days(${value / 3}) by eating ${(2 * value) / 3} oranges.`,
                { third: value / 3 },
            );
            best = Math.min(best, 1 + (yield* solve(value / 3)));
        }

        memo.set(value, best);
        yield frame(
            4,
            value,
            new Map([[`${[...memo.keys()].sort((a, b) => a - b).indexOf(value) + 1},1`, "sorted"]]),
            `Memoize days(${value}) = ${best}.`,
            { best },
        );
        return best;
    };

    const answer = yield* solve(n);

    yield frame(5, n, new Map([["0,1", "sorted"]]), `Done: ${n} oranges need ${answer} day(s).`, {
        answer,
    });
}

/** The orange-eating module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-days-to-eat-n-oranges",
    name: "Minimum Number of Days to Eat N Oranges",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "memo <- { 0: 0 }",
        "days(n) <- 1 + days(n - 1)",
        "if n mod 2 = 0: days(n) <- min(days(n), 1 + days(n / 2))",
        "if n mod 3 = 0: days(n) <- min(days(n), 1 + days(n / 3))",
        "memo[n] <- days(n)",
        "done: memo[n] is the minimum number of days",
    ],
    education: {
        intuition:
            "Every day removes oranges, so the problem is a shortest path from n to 0 where the allowed steps depend on divisibility. The best strategy often eats a few single oranges to reach a number divisible by 2 or 3, then takes a big bite. Memoizing each count avoids solving the same subproblem many times.",
        invariants: [
            "Every memo entry is the exact minimum for that orange count.",
            "Each recursive call uses a strictly smaller orange count.",
            "The answer is nondecreasing in n because more oranges cannot be easier.",
        ],
        correctness:
            "Any optimal plan for n begins with one legal move: eat 1, or eat half if n is even, or eat two thirds if n is divisible by 3. After that move the remaining problem is optimal for the smaller count, or the plan could be improved. Hence the minimum over the legal first moves of one plus the optimum of the remainder is exactly the optimum for n, and the base case days(0) = 0 is immediate. Memoization returns the same value as the full recursion, so induction on n proves every stored entry correct.",
        complexityRationale:
            "This bounded version memoizes at most n + 1 counts, and each state does constant work plus its recursive calls, so the total time is O(n). The memo table and recursion stack use O(n) space.",
        uses: [
            "Teaching shortest-path recurrences with divisibility moves",
            "Resource reduction planning where large batches are only available at multiples",
            "Exercises on the difference between greedy choices and exact DP",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "LeetCode problem 1553, Minimum Number of Days to Eat N Oranges",
        ],
        workedExample:
            "For n = 10, eat 1 orange to reach 9, eat 6 to leave 3, eat 2 to leave 1, then eat 1: four days. The half moves alone give 10, 5, 4, 2, 1, 0 in five days, so the divisibility route is better.",
    },
};

export default module;
