/**
 * knight-probability-chessboard.ts - Knight Probability in Chessboard
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A knight starts on one square of an n by n board and makes exactly k moves.
 * On every move each of the eight knight jumps is equally likely, and a jump
 * that leaves the board is simply lost. The probability of standing on the
 * board after k moves is the total probability mass that survives.
 *
 * The visualization keeps one probability per square and advances it one move
 * at a time:
 *
 *   next[target] += prob[source] / 8   for every target that stays on board
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n^2)
 *   Space: O(n^2) for the two probability layers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per board square; the label is the current probability.
 *   - The source square is YELLOW (comparing).
 *   - Reachable targets are PINK (highlight) and surviving mass is BLUE.
 *   - The final frame is GREEN (sorted) and reports the answer.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { n?: number; k?: number; startRow?: number; startCol?: number };

const MOVES: Array<[number, number]> = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
];

/** Clamp an arbitrary input to an integer in [lo, hi], or use the fallback. */
function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(num)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const n = clampInt(task.n, 3, 8, 6);
    const k = clampInt(task.k, 0, 6, 3);
    const startRow = clampInt(task.startRow, 0, n - 1, 0);
    const startCol = clampInt(task.startCol, 0, n - 1, 0);

    const size = n * n;
    let prob = new Array<number>(size).fill(0);
    prob[startRow * n + startCol] = 1;
    let step = 0;

    const cells = (current: number, targets: Set<number>): VisualEntity[] =>
        prob.map((p, index) => {
            const row = Math.floor(index / n);
            const col = index % n;
            let state: EntityState = "idle";
            if (index === current) {
                state = "comparing";
            } else if (targets.has(index)) {
                state = "highlight";
            } else if (p > 0) {
                state = "active";
            }
            return {
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: p > 0 ? p.toFixed(3) : ".",
                value: p,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, probability: p },
            };
        });

    const onBoard = (): number => prob.reduce((sum, p) => sum + p, 0);

    const emit = (
        line: number,
        description: string,
        current = -1,
        targetList: number[] = [],
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(current, new Set(targetList)),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, k, startRow, startCol, onBoard: onBoard(), ...extra },
    });

    yield emit(
        0,
        `Place probability 1 at (${startRow}, ${startCol}) on a ${n} by ${n} board.`,
        startRow * n + startCol,
    );

    for (let move = 1; move <= k; move += 1) {
        yield emit(1, `Move ${move} of ${k}: advance the probability layer.`, -1, [], { move });
        const next = new Array<number>(size).fill(0);
        yield emit(2, "Clear the next layer to all zeros.", -1, [], { move });

        for (let index = 0; index < size; index += 1) {
            const p = prob[index] as number;
            if (p <= 0) continue;
            const row = Math.floor(index / n);
            const col = index % n;
            yield emit(3, `Consider (${row}, ${col}) holding probability ${p.toFixed(6)}.`, index, [], {
                move,
            });
            yield emit(4, `Try each of the eight knight moves from (${row}, ${col}).`, index, [], {
                move,
            });

            const targets: number[] = [];
            let offBoard = 0;
            for (const [dr, dc] of MOVES) {
                const nr = row + dr;
                const nc = col + dc;
                if (nr < 0 || nr >= n || nc < 0 || nc >= n) {
                    offBoard += 1;
                } else {
                    targets.push(nr * n + nc);
                }
            }
            if (offBoard > 0) {
                yield emit(
                    5,
                    `${offBoard} of the eight jumps leave the board and contribute 0.`,
                    index,
                    targets,
                    { move, offBoard },
                );
            }

            const share = p / 8;
            for (const target of targets) {
                next[target] = (next[target] as number) + share;
            }
            yield emit(
                6,
                `Add ${share.toFixed(6)} to each of the ${targets.length} on-board target(s).`,
                index,
                targets,
                { move, share },
            );
        }

        prob = next;
        yield emit(
            7,
            `After move ${move}: total probability still on the board is ${onBoard().toFixed(6)}.`,
            -1,
            [],
            { move },
        );
    }

    yield emit(
        8,
        `Answer: the knight remains on the board with probability ${onBoard().toFixed(6)}.`,
        -1,
        [],
        { answer: onBoard() },
    );
}

const module: AlgorithmModule = {
    id: "knight-probability-chessboard",
    name: "Knight Probability in Chessboard",
    category: "dynamic-programming",
    complexity: { time: "O(k * n^2)", space: "O(n^2)" },
    defaultInput: { n: 6, k: 3, startRow: 0, startCol: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "place probability 1 at the start cell and 0 elsewhere",
        "for each move from 1 to k",
        "  clear the next probability layer",
        "  for each cell holding positive probability",
        "    try the eight knight moves",
        "    discard jumps that leave the board (they contribute 0)",
        "    add one eighth of the cell probability to every on-board target",
        "  replace the layer with the next one",
        "answer <- sum of the probabilities after k moves",
    ],
    education: {
        intuition:
            "Track where the knight could be, not where it is. Each square carries the chance of being there, and one move spreads that chance evenly over the up to eight legal destinations. Jumps off the board are dropped, so the surviving total shrinks exactly when the knight is near an edge. After k spreads the total is the answer.",
        invariants: [
            "After m moves, every entry of the layer is non-negative and the entries sum to the probability of staying on the board.",
            "The entries of the layer sum to 1 minus the probability mass that has already left the board.",
            "A cell's mass is split into eight equal shares, one per knight jump, before boundary checks.",
        ],
        correctness:
            "The process is a Markov chain on the board squares with transition probability 1/8 to each legal knight destination. Starting from the indicator vector of the initial square, m matrix-vector products give exactly the distribution after m moves. Dropping transitions that leave the board is the same as an absorbing loss state that is excluded from the total, so the sum of the final distribution is the probability of remaining on the board. Induction on the number of moves proves each layer equals the true distribution.",
        complexityRationale:
            "Each of the k moves scans n^2 cells and does at most eight constant-time updates per cell, so the time is O(k * n^2). Only the current and next layers are stored, each with n^2 entries, giving O(n^2) space.",
        uses: [
            "Teaching Markov chains and absorbing boundaries",
            "Modeling random walks on finite boards and grids",
            "A compact example of rolling-array dynamic programming",
        ],
        references: [
            "Feller, An Introduction to Probability Theory and Its Applications, Volume 1, Wiley",
            "Grinstead and Snell, Introduction to Probability, American Mathematical Society",
        ],
        workedExample:
            "On a 3 by 3 board starting at the corner (0,0) with one move, only (1,2) and (2,1) stay on the board, so the probability is 2/8 = 0.25. A second move spreads each of those two masses again, and the surviving sum is the new answer.",
    },
};

export default module;
