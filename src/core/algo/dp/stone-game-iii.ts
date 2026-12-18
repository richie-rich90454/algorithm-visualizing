/**
 * stone-game-iii.ts - Stone Game III
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players alternately take one, two, or three stones from the front of a
 * row. The player with the most stones wins. With suffix sums,
 *
 *   dp[i] = max over take = 1..3 of suffix[i] - dp[i + take]
 *
 * is the best total the player to move can secure from position i, because the
 * opponent then gets dp[i + take] of the remaining stones.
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
 *   - Row 0 holds the piles, row 1 the suffix sums, row 2 the dp values.
 *   - The position being solved is YELLOW (comparing); the three replies it
 *     reads are PINK (highlight); solved positions are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - suffix[i] = dp[i] + dp[i + take*] when take* is an optimal move.
 *   - dp[0] versus suffix[0] - dp[0] decides the winner.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PILES = [1, 2, 3, 7];

/**
 * Build cells for the three-row table.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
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
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { piles?: number[] } | null) ?? {};
    const piles = (Array.isArray(task.piles) && task.piles.length > 0 ? task.piles : DEFAULT_PILES)
        .slice(0, 100)
        .map((p) => Number(p) || 0);
    const n = piles.length;
    const suffix = new Array<number>(n + 1).fill(0);
    const dp = new Array<number>(n + 1).fill(0);
    let step = 0;

    const display = (): number[][] => {
        const pileRow = new Array<number>(n + 1).fill(0);
        for (let i = 0; i < n; i += 1) pileRow[i] = piles[i] ?? 0;
        return [pileRow, [...suffix], [...dp]];
    };
    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map<string, EntityState>([
            [`1,${n}`, "sorted"],
            [`2,${n}`, "sorted"],
        ]),
        "Past the end there are no stones: suffix[n] = dp[n] = 0.",
        { n },
    );

    for (let i = n - 1; i >= 0; i -= 1) {
        yield frame(
            1,
            new Map<string, EntityState>([[`2,${i}`, "active"]]),
            `Solve position ${i}.`,
            { i },
        );
        suffix[i] = (suffix[i + 1] ?? 0) + (piles[i] ?? 0);
        yield frame(
            2,
            new Map<string, EntityState>([[`1,${i}`, "sorted"]]),
            `suffix[${i}] = ${suffix[i + 1] ?? 0} + ${piles[i] ?? 0} = ${suffix[i]}.`,
            { i, suffix: suffix[i] ?? 0 },
        );
        let best = -Infinity;
        for (let take = 1; take <= 3 && i + take <= n; take += 1) {
            yield frame(
                3,
                new Map<string, EntityState>([
                    [`2,${i}`, "comparing"],
                    [`2,${i + take}`, "highlight"],
                ]),
                `Consider taking ${take} pile${take === 1 ? "" : "s"}.`,
                { i, take },
            );
            const candidate = (suffix[i] ?? 0) - (dp[i + take] ?? 0);
            yield frame(
                4,
                new Map<string, EntityState>([[`2,${i + take}`, "highlight"]]),
                `candidate = ${suffix[i] ?? 0} - ${dp[i + take] ?? 0} = ${candidate}.`,
                { i, take, candidate },
            );
            if (candidate > best) {
                best = candidate;
                dp[i] = candidate;
                yield frame(
                    5,
                    new Map<string, EntityState>([[`2,${i}`, "sorted"]]),
                    `dp[${i}] improves to ${candidate}.`,
                    { i, value: candidate },
                );
            }
        }
    }

    const alice = dp[0] ?? 0;
    const bob = (suffix[0] ?? 0) - alice;
    const winner = alice > bob ? "Alice" : bob > alice ? "Bob" : "Tie";
    yield frame(
        6,
        new Map<string, EntityState>([
            ["2,0", "sorted"],
            ["1,0", "sorted"],
        ]),
        `Alice ${alice}, Bob ${bob}: ${winner} wins.`,
        { alice, bob, winner },
    );
}

const module: AlgorithmModule = {
    id: "stone-game-iii",
    name: "Stone Game III",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { piles: DEFAULT_PILES },
    visualType: "grid",
    run,
    pseudocode: [
        "set up suffix[n] <- 0 and dp[n] <- 0",
        "for i from n-1 down to 0",
        "suffix[i] <- suffix[i+1] + piles[i]",
        "for take from 1 to 3 while i + take <= n",
        "candidate <- suffix[i] - dp[i+take]",
        "dp[i] <- max(dp[i], candidate)",
        "done: dp[0] compared with suffix[0] - dp[0] names the winner",
    ],
    education: {
        intuition:
            "From position i the player to move takes some stones and hands the rest to the opponent. The stones left are worth suffix[i] in total, so the mover's share is that total minus whatever the opponent can secure from the new position. Trying all three takes and keeping the best gives the value of the position.",
        invariants: [
            "dp[i] is the most stones the player to move can get from i onward.",
            "suffix[i] is the total of all piles from i onward.",
            "The opponent's share from i is suffix[i] - dp[i].",
        ],
        correctness:
            "Every legal move takes one to three piles and leaves a smaller position solved already because i is processed downward. The mover's payoff for a move is suffix[i] - dp[i+take], and the best move maximizes it, which is exactly the recurrence. Induction from the empty suffix proves dp[0], and comparing it with the remainder decides the winner.",
        complexityRationale:
            "Each position is solved once and considers at most three moves, so time is O(n). The suffix and dp arrays take O(n) space.",
        uses: [
            "Optimal play in a take-from-front game",
            "Teaching minimax collapsed into one value per state",
            "Warm-up for game DP with a bounded move set",
        ],
        references: [
            "LeetCode problem 1406, Stone Game III",
            "Bellman, Dynamic Programming, sequential decision processes",
        ],
        workedExample:
            "For piles 1, 2, 3, 7 the best first move takes 1, 2, 3 for six stones, leaving 7 to Bob, so Bob wins 7 to 6.",
    },
};

export default module;
