/**
 * integer-replacement.ts - Integer Replacement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reduce a positive integer n to 1 with the fewest operations, where one
 * operation is n / 2 when n is even, or n - 1 or n + 1 when n is odd:
 *
 *   f(1) = 0
 *   f(n) = 1 + f(n / 2)                            if n is even
 *   f(n) = 1 + min(f(n - 1), f(n + 1))             if n is odd
 *
 * Memoizing f solves each value once. For odd n both neighbors are even, so
 * each branch immediately halves and the recursion always shrinks.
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
 *   - The top row lists the integers; the bottom row holds their memoized f.
 *   - The value being solved is YELLOW (comparing).
 *   - Cached values reused by a call are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every call stores its answer, so repeated subproblems are free.
 *   - The n + 1 branch matters: for 15 it is shorter than 15 - 1.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Two rows of cells: the integer labels and their memoized values.
 *
 * @param display f values indexed by n; -1 marks an unknown entry.
 * @param states Optional n to state overrides for the value row.
 * @returns Cell entities for the grid layout.
 */
function makeCells(display: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let n = 1; n < display.length; n += 1) {
        const value = display[n] ?? -1;
        cells.push({
            id: `label-${n}`,
            type: "cell" as const,
            label: String(n),
            value: n,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: n - 1, n },
        });
        cells.push({
            id: `value-${n}`,
            type: "cell" as const,
            label: value < 0 ? "?" : String(value),
            value,
            state: states.get(n) ?? (value < 0 ? "idle" : "visited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: n - 1, n },
        });
    }
    return cells;
}

/**
 * The integer replacement generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n0 = Number.isInteger(task.n) && (task.n ?? 0) > 0 ? Math.min(task.n as number, 400) : 15;
    const maxN = n0 + 1;
    const display: number[] = new Array<number>(maxN + 1).fill(-1);
    const memo = new Map<number, number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(display),
        edges: [],
        description: `Start with n = ${n0}: halve even values, and add or subtract one from odd values, until 1 is reached.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: n0, rows: 2, cols: maxN },
    };
    step += 1;

    const solve = function* (n: number): Generator<VisualFrame, number, unknown> {
        yield {
            stepNumber: step,
            entities: makeCells(display, new Map([[n, "comparing"]])),
            edges: [],
            description: `solve(${n}): look up ${n} in the memo table.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n },
        };
        step += 1;

        const cached = memo.get(n);
        if (cached !== undefined) {
            yield {
                stepNumber: step,
                entities: makeCells(display, new Map([[n, "highlight"]])),
                edges: [],
                description: `Memo hit: f(${n}) = ${cached} is already known.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, value: cached },
            };
            step += 1;
            return cached;
        }

        if (n === 1) {
            memo.set(1, 0);
            display[1] = 0;
            yield {
                stepNumber: step,
                entities: makeCells(display, new Map([[1, "sorted"]])),
                edges: [],
                description: "Base case: 1 is already the target, so f(1) = 0.",
                codeLineNumber: 0,
                layout: "grid",
                meta: { n: 1, value: 0 },
            };
            step += 1;
            return 0;
        }

        let result: number;
        if (n % 2 === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(display, new Map([[n, "comparing"]])),
                edges: [],
                description: `${n} is even: one halving step leads to ${n / 2}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, next: n / 2 },
            };
            step += 1;
            result = 1 + (yield* solve(n / 2));
        } else {
            yield {
                stepNumber: step,
                entities: makeCells(display, new Map([[n, "comparing"]])),
                edges: [],
                description: `${n} is odd: compare the paths through ${n - 1} and ${n + 1}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, down: n - 1, up: n + 1 },
            };
            step += 1;
            const down = yield* solve(n - 1);
            const up = yield* solve(n + 1);
            result = 1 + Math.min(down, up);
        }

        memo.set(n, result);
        display[n] = result;
        yield {
            stepNumber: step,
            entities: makeCells(display, new Map([[n, "sorted"]])),
            edges: [],
            description: `Store f(${n}) = ${result} in the memo table.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, value: result },
        };
        step += 1;
        return result;
    };

    const answer = yield* solve(n0);

    yield {
        stepNumber: step,
        entities: makeCells(display, new Map([[n0, "sorted"]])),
        edges: [],
        description: `Done: f(${n0}) = ${answer} operations reduce ${n0} to 1.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n: n0, answer },
    };
}

/** The integer replacement module, registered with the engine. */
const module: AlgorithmModule = {
    id: "integer-replacement",
    name: "Integer Replacement",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 15 },
    visualType: "grid",
    run,
    pseudocode: [
        "f(1) <- 0: already at 1, no operations remain",
        "f(n): if the memo table has n, return that value",
        "if n is even: f(n) <- 1 + f(n / 2)",
        "if n is odd: f(n) <- 1 + min(f(n - 1), f(n + 1))",
        "store f(n) in the memo table and return it",
        "answer <- f(n0), the fewest operations that reduce n0 to 1",
    ],
    education: {
        intuition:
            "Halving even numbers is forced. For an odd number the choice between n - 1 and n + 1 decides whether the next halving lands on a smaller or larger value, and that can matter a lot, so the optimal choice is memoized rather than guessed.",
        invariants: [
            "f(n) is the exact minimum operation count from n to 1.",
            "Every entry in the memo table was computed from smaller subproblems or a cached one.",
            "For odd n both n - 1 and n + 1 are even, so both branches halve on their next step.",
        ],
        correctness:
            "Any optimal sequence starts with one legal operation. If n is even the only operation is n / 2, giving 1 + f(n / 2). If n is odd the first operation is n - 1 or n + 1, giving 1 + min(f(n - 1), f(n + 1)). These cases are exhaustive, and the memo table returns the same optimal value whenever a subproblem repeats, so induction on n proves the computed f is optimal.",
        complexityRationale:
            "There are at most n + 2 distinct integers reachable before the values collapse, and each is solved once with constant work because memo hits return immediately. That gives O(n) time and O(n) space for the memo table and the display.",
        uses: [
            "Bit-manipulation puzzles that minimize a reduction cost",
            "A compact example of memoized recursion with a non-obvious branch",
            "Teaching why greedy choices need proof",
        ],
        references: [
            "LeetCode problem 397, Integer Replacement",
            "Cormen et al., Introduction to Algorithms, memoization and dynamic programming",
        ],
        workedExample:
            "For 15, 15 + 1 = 16 then 16 -> 8 -> 4 -> 2 -> 1 takes 5 operations, while 15 - 1 = 14 -> 7 -> 8 -> 4 -> 2 -> 1 takes 6. The minimum is 5.",
    },
};

export default module;
