/**
 * tennis-game-win-probability-dp.ts - Tennis Game Win Probability.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tennis game is won by the first player to reach four points with a lead of
 * at least two. From any score (a, b) the server wins the next point with
 * probability p and the receiver wins it with probability q = 1 - p, so
 *
 *   W[a][b] = p * W[a+1][b] + q * W[a][b+1]
 *
 * When both players have three points the game is at deuce and the equation
 * becomes circular: two points in a row win, two losses return to deuce, and
 * anything else returns to deuce as well. Solving that cycle gives
 *
 *   W[3][3] = p^2 / (p^2 + q^2).
 *
 * The advantage states then follow from deuce, and every other score is a
 * plain backward table fill.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - the score table has a fixed 5 by 5 shape
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are server points, columns are receiver points.
 *   - The cell being solved is GREEN (active).
 *   - The two cells it reads from are YELLOW (comparing).
 *   - Terminal and finished cells are BLUE (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** The table spans scores 0..4 on each axis; 4 means "four or more". */
const SIZE = 5;

/**
 * Build the 5 by 5 score table.
 *
 * @param win Win probability indexed by server points, then receiver points.
 * @param states Optional "a,b" -> state overrides.
 * @returns Cell entities in row-major order.
 */
function makeCells(win: number[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let a = 0; a < SIZE; a += 1) {
        for (let b = 0; b < SIZE; b += 1) {
            const value = win[a]?.[b] ?? 0;
            cells.push({
                id: `cell-${a}-${b}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: states.get(`${a},${b}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: a, col: b },
            });
        }
    }
    return cells;
}

/**
 * The tennis game probability generator.
 *
 * @param input `{ servePointWinProbability }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { servePointWinProbability?: number } | null) ?? {};
    const raw =
        typeof task.servePointWinProbability === "number" ? task.servePointWinProbability : 0.6;
    const p = Math.min(1, Math.max(0, Number.isFinite(raw) ? raw : 0.6));
    const q = 1 - p;

    const win: number[][] = Array.from({ length: SIZE }, () => new Array<number>(SIZE).fill(0));
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(win, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { serverPointWinProbability: p, ...meta },
    });

    yield frame(
        0,
        new Map(),
        `Server wins each point with p = ${p.toFixed(2)}; the table holds the server's game win probability.`,
    );

    const terminal = new Map<string, EntityState>();
    for (let a = 0; a < SIZE; a += 1) {
        for (let b = 0; b < SIZE; b += 1) {
            if (a >= 4 && a - b >= 2) {
                win[a]![b] = 1;
                terminal.set(`${a},${b}`, "sorted");
            } else if (b >= 4 && b - a >= 2) {
                win[a]![b] = 0;
                terminal.set(`${a},${b}`, "sorted");
            }
        }
    }
    yield frame(
        1,
        terminal,
        "Terminal scores: four points with a two-point lead wins the game, so those cells are 1 or 0.",
    );

    const deuce = (p * p) / (p * p + q * q);
    win[3]![3] = deuce;
    win[4]![4] = deuce;
    yield frame(
        2,
        new Map([
            ["3,3", "active"],
            ["4,4", "active"],
        ]),
        `At deuce W = p^2 / (p^2 + q^2) = ${deuce.toFixed(3)}: two points in a row win, two losses return to deuce.`,
        { deuce },
    );

    const advServer = p + q * deuce;
    const advReceiver = p * deuce;
    win[4]![3] = advServer;
    win[3]![4] = advReceiver;
    yield frame(
        3,
        new Map([
            ["4,3", "active"],
            ["3,4", "active"],
            ["3,3", "highlight"],
        ]),
        `Advantage server ${advServer.toFixed(3)} and advantage receiver ${advReceiver.toFixed(3)} both feed back into deuce.`,
        { advServer, advReceiver },
    );

    const value = (a: number, b: number): number => win[a]?.[b] ?? 0;
    for (let a = 3; a >= 0; a -= 1) {
        for (let b = 3; b >= 0; b -= 1) {
            if (a === 3 && b === 3) continue;
            const nextA = value(a + 1, b);
            const nextB = value(a, b + 1);
            win[a]![b] = p * nextA + q * nextB;
            yield frame(
                4,
                new Map([
                    [`${a},${b}`, "active"],
                    [`${a + 1},${b}`, "comparing"],
                    [`${a},${b + 1}`, "comparing"],
                ]),
                `Score ${a}-${b}: W = ${p.toFixed(2)} * ${nextA.toFixed(3)} + ${q.toFixed(2)} * ${nextB.toFixed(3)} = ${value(a, b).toFixed(3)}.`,
                { serverPoints: a, receiverPoints: b },
            );
        }
    }

    yield frame(
        5,
        new Map([["0,0", "sorted"]]),
        `The server wins the game with probability ${value(0, 0).toFixed(4)}.`,
        { answer: value(0, 0) },
    );
}

/** The tennis game probability module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tennis-game-win-probability-dp",
    name: "Tennis Game Win Probability",
    category: "dynamic-programming",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { servePointWinProbability: 0.6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set p <- server point probability, q <- 1-p; zero the score table W",
        "mark terminal scores: W[a][b] <- 1 or 0 once a side leads by two with four points",
        "solve deuce: W[3][3] <- p^2 / (p^2 + q^2)",
        "advantage server W[4][3] <- p + q*W[3][3]; advantage receiver W[3][4] <- p*W[3][3]",
        "for a <- 3 down to 0, b <- 3 down to 0 (skip deuce): W[a][b] <- p*W[a+1][b] + q*W[a][b+1]",
        "done: W[0][0] is the probability the server wins the game",
    ],
    education: {
        intuition:
            "Every point moves the score to a neighboring cell, so the chance of winning from a score is the average of the two cells one step ahead, weighted by who is more likely to win the point. Deuce is the only spot that can loop forever, and that loop has a closed form, which unlocks the whole table.",
        invariants: [
            "After a cell is filled it never changes again.",
            "W[a][b] is the server's win probability, so W[a][b] + W[b][a] need not equal one when p differs from one half.",
            "Terminal cells hold exactly 1 or 0.",
        ],
        correctness:
            "Condition on the next point: with probability p the score becomes (a+1, b) and with probability q it becomes (a, b+1), so the recurrence is the law of total probability. The deuce value solves the same equation restricted to the cycle deuce -> advantage -> deuce, and the unique solution of that linear equation is p^2/(p^2+q^2). Filling in decreasing total score order means every right-hand side is already final, hence every cell equals the true win probability.",
        complexityRationale:
            "The score table has a fixed five by five shape regardless of p, so both time and space are constant. Only the deuce algebra and one pass over the cells are performed.",
        uses: [
            "Comparing the value of serving against returning in tennis analytics",
            "Teaching absorbing Markov chains with a small closed-form cycle",
            "Template for win-probability models in other rally sports such as badminton or squash",
        ],
        references: [
            "Grinstead and Snell, Introduction to Probability, Chapter 11 (Markov chains)",
            "Bertsekas and Tsitsiklis, Introduction to Probability, Section 7 on expected value equations",
        ],
        workedExample:
            "With p = 0.6, deuce is 0.36 / 0.52 = 0.692. Advantage server is 0.6 + 0.4 * 0.692 = 0.877 and advantage receiver is 0.6 * 0.692 = 0.415. Filling the table backwards gives W[0][0] = 0.736, so the server wins about 74 percent of games.",
    },
};

export default module;
