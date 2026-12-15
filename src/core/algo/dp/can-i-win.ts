/**
 * can-i-win.ts - Can I Win
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players alternately pick an unused integer from 1 to maxChoosableInteger
 * and add it to a running total. The player who makes the total reach
 * desiredTotal wins. Decide whether the first player can force a win.
 *
 * The set of used numbers is a bitmask, and the running total is the sum of
 * its bits, so the mask alone is the state:
 *
 *   win(mask) = exists unused i such that
 *                 total(mask) + i >= target  or  not win(mask + i)
 *
 * The result is memoized because the same mask is reached by many move orders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^M * M)
 *   Space: O(2^M)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The top row lists the numbers 1 to M with free or used labels.
 *   - The number being tried is YELLOW (comparing).
 *   - The footer shows the mask, the running total, and the current verdict.
 *   - Winning states are GREEN (sorted) once memoized.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - total(mask) is the sum of the numbers selected by mask.
 *   - win(mask) depends only on mask, never on who moved last.
 *   - If the sum of all numbers is below desiredTotal, nobody can win.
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

/** Sum of the numbers selected by a bitmask. */
function maskTotal(mask: number, max: number): number {
    let total = 0;
    for (let i = 1; i <= max; i += 1) if ((mask & (1 << (i - 1))) !== 0) total += i;
    return total;
}

/**
 * Memoized minimax over used-number masks.
 *
 * @param input `{ maxChoosableInteger, desiredTotal }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { maxChoosableInteger?: number; desiredTotal?: number } | null) ?? {};
    const max = Math.max(1, Math.min(12, Math.floor(Number(task.maxChoosableInteger ?? 4)) || 4));
    const target = Math.max(0, Math.min(80, Math.floor(Number(task.desiredTotal ?? 6)) || 0));
    const full = (1 << max) - 1;
    const memo = new Map<number, boolean>();
    let step = 0;

    const frame = (
        line: number,
        mask: number,
        total: number,
        trying: number,
        verdict: string,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const numbers: number[] = Array.from({ length: max }, (_, index) => index + 1);
        const used: string[] = numbers.map((value) =>
            (mask & (1 << (value - 1))) !== 0 ? "used" : "free",
        );
        const matrix: Array<Array<number | string>> = [
            ["number", ...numbers],
            ["state", ...used],
            ["mask", mask],
            ["total", total],
            ["trying", trying || "-"],
            ["verdict", verdict],
        ];
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { max, target, mask, total, ...meta },
        };
    };

    yield frame(
        0,
        0,
        0,
        0,
        "unknown",
        new Map(),
        `Numbers 1 to ${max}, target ${target}. Start with an empty mask and memo.`,
    );

    const solve = function* (mask: number, total: number): Generator<VisualFrame, boolean, unknown> {
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        if (mask === full) {
            memo.set(mask, false);
            yield frame(
                4,
                mask,
                total,
                0,
                "lose",
                new Map(),
                `Every number is used and nobody reached the target: the player to move loses.`,
            );
            return false;
        }

        yield frame(
            1,
            mask,
            total,
            0,
            "explore",
            new Map(),
            `Explore mask ${mask} with total ${total}.`,
        );

        for (let i = 1; i <= max; i += 1) {
            const bit = 1 << (i - 1);
            if ((mask & bit) !== 0) continue;
            yield frame(
                1,
                mask,
                total,
                i,
                "explore",
                new Map([[`1,${i - 1}`, "comparing"]]),
                `Try the unused number ${i}.`,
                { trying: i },
            );
            if (total + i >= target) {
                memo.set(mask, true);
                yield frame(
                    2,
                    mask,
                    total,
                    i,
                    "win",
                    new Map([[`1,${i - 1}`, "sorted"]]),
                    `${total} + ${i} reaches ${target}, so the player to move wins immediately.`,
                    { trying: i },
                );
                return true;
            }
            const child = yield* solve(mask | bit, total + i);
            yield frame(
                3,
                mask,
                total,
                i,
                child ? "child wins" : "child loses",
                new Map([[`1,${i - 1}`, "active"]]),
                child
                    ? `The opponent wins after ${i}, so this move is not a winning one.`
                    : `The opponent loses after ${i}, so this move wins.`,
                { trying: i, childWins: child },
            );
            if (!child) {
                memo.set(mask, true);
                return true;
            }
        }

        memo.set(mask, false);
        yield frame(
            4,
            mask,
            total,
            0,
            "lose",
            new Map(),
            `No move wins from mask ${mask}: memoize a loss.`,
        );
        return false;
    };

    const firstPlayerWins = yield* solve(0, 0);

    yield frame(
        5,
        full,
        maskTotal(full, max),
        0,
        firstPlayerWins ? "win" : "lose",
        new Map(),
        `Done: the first player ${firstPlayerWins ? "can" : "cannot"} force a win.`,
        { answer: firstPlayerWins },
    );
}

/** The Can I Win module, registered with the engine. */
const module: AlgorithmModule = {
    id: "can-i-win",
    name: "Can I Win",
    category: "dynamic-programming",
    complexity: { time: "O(2^M * M)", space: "O(2^M)" },
    defaultInput: { maxChoosableInteger: 4, desiredTotal: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "memo <- empty; mask <- 0; total <- 0",
        "for each number i not in mask:",
        "if total + i >= target: return true",
        "if not win(mask + i, total + i): return true",
        "if no move won: memo[mask] <- false; return false",
        "done: first player wins iff win(0)",
    ],
    education: {
        intuition:
            "The only information that matters at a turn is which numbers are gone and how close the running total is, and the total is determined by the used set. That makes the used set a complete state. From a state, a move wins if it reaches the target immediately or if it hands the opponent a losing state, which is ordinary minimax with memoization.",
        invariants: [
            "total always equals the sum of the numbers in mask.",
            "memo[mask] is stored only after every child mask has been resolved.",
            "A state is winning exactly when some legal move reaches the target or leads to a losing state.",
        ],
        correctness:
            "The game is finite and has no draws, so every state is winning or losing for the player to move. If a move reaches the target, the mover wins at once. Otherwise the turn passes, and the mover wins exactly when the opponent loses in the resulting state. The recurrence checks every legal move and returns true on the first winning one, and returns false only after all moves fail. Induction on the number of unused numbers, with the full mask as the losing base case, proves each memo entry correct.",
        complexityRationale:
            "There are 2^M masks and each state scans at most M numbers, so the memoized search takes O(2^M * M) time. The memo table holds one boolean per mask, for O(2^M) space.",
        uses: [
            "Teaching game-tree search with state compression",
            "Solving small impartial games exactly",
            "Analyzing subtraction and take-away games",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays, A K Peters, 2001",
            "LeetCode problem 464, Can I Win",
        ],
        workedExample:
            "With numbers 1 to 4 and target 6, picking 1 is a winning first move. Whatever the opponent picks next, the total is at most 5, and a remaining number can always push it to 6 or more.",
    },
};

export default module;
