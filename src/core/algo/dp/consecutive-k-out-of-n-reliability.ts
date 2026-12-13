/**
 * consecutive-k-out-of-n-reliability.ts – Consecutive-k-out-of-n:F Reliability
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A consecutive-k-out-of-n:F system has n components in a line and fails as
 * soon as k consecutive components fail. Each component fails independently
 * with probability q = 1-p. The reliability R is the probability that no run
 * of k failures ever appears.
 *
 * The DP tracks the length r of the failure run ending at the current
 * position:
 *
 *     dp[0][0] = 1
 *     dp[i][0]     += dp[i-1][r] * p        for every r
 *     dp[i][r+1]   += dp[i-1][r] * q        when r + 1 < k
 *     R            = sum over r of dp[n][r]
 *
 * Why DP works: the future depends on the past only through the current run
 * length, so the k possible run lengths are a complete state.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n·k)
 *   Space: O(n·k)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The transition source is PINK (highlight).
 *   - The target cell being updated is YELLOW (comparing).
 *   - The final reliability row is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - k = 1 gives R = p^n; k = n gives R = 1 - q^n.
 *   - The sliding-window state is why the DP is linear rather than 2^n.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for the run-length table.
 *
 * @param matrix The probability table.
 * @param filledRows Rows that already hold final values.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(
    matrix: number[][],
    filledRows: number,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            const isFilled = row <= filledRows;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: isFilled ? value.toFixed(4) : "·",
                value,
                state: states.get(`${row},${col}`) ?? (isFilled ? "idle" : "unvisited"),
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
 * The consecutive-k reliability generator.
 *
 * @param input `{ n, k, p }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number; p?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isInteger(task.n) && task.n > 0 && task.n <= 20
            ? task.n
            : 8;
    const requestedK =
        typeof task.k === "number" && Number.isInteger(task.k) && task.k > 0 ? task.k : 3;
    const k = Math.min(requestedK, n);
    const p = typeof task.p === "number" && task.p >= 0 && task.p <= 1 ? task.p : 0.9;
    const q = 1 - p;

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(k).fill(0));
    dp[0][0] = 1;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, 0, new Map<string, EntityState>([["0,0", "sorted"]])),
        edges: [],
        description: `Initialize dp[0][0] = 1 with p = ${p} and q = ${q}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, k, p, q },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(
                dp,
                i - 1,
                new Map<string, EntityState>([[`${i},0`, "active"]]),
            ),
            edges: [],
            description: `Component ${i}: extend each surviving failure run.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i, n, k },
        };
        step += 1;

        for (let r = 0; r < k; r += 1) {
            const source = dp[i - 1][r] ?? 0;
            if (source === 0) continue;

            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    i - 1,
                    new Map<string, EntityState>([[`${i - 1},${r}`, "comparing"]]),
                ),
                edges: [],
                description: `Run length r = ${r} has probability ${source.toFixed(6)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, r, source },
            };
            step += 1;

            dp[i][0] += source * p;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp,
                    i - 1,
                    new Map<string, EntityState>([
                        [`${i - 1},${r}`, "highlight"],
                        [`${i},0`, "comparing"],
                    ]),
                ),
                edges: [],
                description: `Component ${i} works: dp[${i}][0] += ${source.toFixed(6)} × ${p} = ${(source * p).toFixed(6)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, r, contribution: source * p },
            };
            step += 1;

            if (r + 1 < k) {
                dp[i][r + 1] += source * q;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        i - 1,
                        new Map<string, EntityState>([
                            [`${i - 1},${r}`, "highlight"],
                            [`${i},${r + 1}`, "comparing"],
                        ]),
                    ),
                    edges: [],
                    description: `Component ${i} fails: dp[${i}][${r + 1}] += ${source.toFixed(6)} × ${q.toFixed(4)} = ${(source * q).toFixed(6)}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { i, r, contribution: source * q },
                };
                step += 1;
            }
        }
    }

    let reliability = 0;
    const finalStates = new Map<string, EntityState>();
    for (let r = 0; r < k; r += 1) {
        reliability += dp[n][r] ?? 0;
        finalStates.set(`${n},${r}`, "sorted");
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp, n, finalStates),
        edges: [],
        description: `System reliability R = sum of the final row = ${reliability.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { reliability, n, k, p },
    };
}

/** The consecutive-k reliability module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A line of components fails when k failures occur back to back. Rather than tracking every component state, the DP remembers only how long the current failure run is. Each new component either resets the run to zero by working or extends it by failing, and the k possible run lengths are enough to summarize the entire past.",
        invariants: [
            "dp[i][r] is the probability that the first i components contain no k-run and end with exactly r consecutive failures.",
            "Only run lengths 0 through k-1 are stored, because a run of k has already failed the system.",
            "The probabilities in each row sum to the probability that the system survives i components.",
        ],
        correctness:
            "Condition on the state after i-1 components. If component i works, the new run length is zero regardless of r. If it fails and r+1 < k, the new run length is r+1. If r+1 = k the system fails and that mass is discarded. These cases are disjoint and exhaustive, so the transitions conserve probability. Induction on i shows every dp entry is the exact probability of its event, and summing the final row gives the survival probability.",
        complexityRationale:
            "There are n rows and k run lengths, and each state performs at most two constant-time updates, for O(n·k) time. The displayed table needs O(n·k) space; a rolling pair of rows would need O(k).",
        uses: [
            "Reliability of sensor arrays and redundant communication links",
            "Availability of conveyor and pipeline systems with serial failure windows",
            "Evaluating inspection policies for safety-critical component chains",
        ],
        references: [
            "Kontoleon, Reliability determination of a consecutive-k-out-of-n:F system, IEEE Transactions on Reliability 29(5), 1980",
            "Kuo and Zuo, Optimal Reliability Modeling: Principles and Applications, Chapter 9",
            "Chiang and Niu, Reliability of Consecutive-k-out-of-n Systems, IEEE Transactions on Reliability 30(1), 1981",
        ],
        workedExample:
            "For n = 3, k = 2, and p = 0.9, the only surviving masks are 000, 001, 010, and 100, giving 0.9³ + 3·0.1·0.9² = 0.972. The DP reaches the same total by carrying run lengths 0 and 1 across the three positions.",
    },
    id: "consecutive-k-out-of-n-reliability",
    name: "Consecutive-k-out-of-n:F Reliability",
    category: "dynamic-programming",
    complexity: { time: "O(n·k)", space: "O(n·k)" },
    defaultInput: { n: 8, k: 3, p: 0.9 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1 and all other dp[i][r] <- 0",
        "for each component position i from 1 to n",
        "  for each current failure run r from 0 to k-1",
        "    dp[i][0] += dp[i-1][r] * p",
        "    if r + 1 < k: dp[i][r+1] += dp[i-1][r] * q",
        "answer <- sum of dp[n][r] over r",
    ],
};

export default module;
