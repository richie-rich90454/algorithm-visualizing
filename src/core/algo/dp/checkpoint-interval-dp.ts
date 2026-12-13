/**
 * checkpoint-interval-dp.ts - Optimal Checkpoint Interval.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A long computation can fail at any moment. Checkpoints save progress but
 * cost time, and after a failure the job restarts from the last checkpoint.
 * For s units of work between checkpoints, with failure rate lambda, recovery
 * cost r, and work rate one, the expected time to finish a segment is
 *
 *   E(s) = (e^(lambda * s) - 1) * (r + 1 / lambda).
 *
 * The best placement of checkpoints is then a segmentation DP:
 *
 *   dp[w] = min( E(w), min over 1 <= s < w of E(s) + c + dp[w - s] )
 *
 * where c is the checkpoint cost. Work is measured in whole units, so
 * checkpoints fall on unit boundaries.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2)
 *   Space: O(T)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds dp values for every amount of remaining work.
 *   - Row 1 holds the segment length chosen for each amount.
 *   - The current amount is GREEN, the segment being tried is YELLOW.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Expected time to finish `work` units between checkpoints.
 *
 * @param work Whole units of work.
 * @param lambda Failure rate per unit.
 * @param recovery Recovery cost after a failure.
 */
function expectedSegment(work: number, lambda: number, recovery: number): number {
    if (work <= 0) return 0;
    if (lambda < 1e-9) return work;
    return (Math.exp(lambda * work) - 1) * (recovery + 1 / lambda);
}

/**
 * Build the display cells.
 *
 * @param dp Best expected completion time per work amount.
 * @param cut Segment length chosen at each amount.
 * @param current Amount being solved.
 * @param trial Segment length being tried, or -1.
 */
function makeCells(
    dp: number[],
    cut: number[],
    current: number,
    trial: number,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    dp.forEach((value, index) => {
        const id = `dp-${index}`;
        const filled = Number.isFinite(value);
        cells.push({
            id,
            type: "cell" as const,
            label: filled ? `${index}: ${value.toFixed(2)}` : `${index}: ?`,
            value: filled ? value : "?",
            state: states.get(id) ?? (index === current ? "active" : filled ? "sorted" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    cut.forEach((length, index) => {
        if (length <= 0) return;
        const id = `cut-${index}`;
        cells.push({
            id,
            type: "cell" as const,
            label: `s=${length}`,
            value: length,
            state: states.get(id) ?? (index === trial ? "comparing" : "path"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        });
    });
    return cells;
}

/**
 * The checkpoint interval generator.
 *
 * @param input `{ work, failureRate, recovery, checkpointCost }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            work?: number;
            failureRate?: number;
            recovery?: number;
            checkpointCost?: number;
        } | null) ?? {};
    const clamp = (value: number | undefined, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.min(high, Math.max(low, value))
            : fallback;
    const total = Math.floor(clamp(task.work, 12, 1, 40));
    const lambda = clamp(task.failureRate, 0.08, 0, 1);
    const recovery = clamp(task.recovery, 2, 0, 50);
    const checkpointCost = clamp(task.checkpointCost, 1, 0, 20);

    const dp = new Array<number>(total + 1).fill(Number.NaN);
    const cut = new Array<number>(total + 1).fill(0);
    let step = 0;

    const frame = (
        line: number,
        current: number,
        trial: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        states: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, cut, current, trial, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { work: total, failureRate: lambda, recovery, checkpointCost, ...meta },
    });

    yield frame(
        0,
        -1,
        -1,
        `${total} units of work, failure rate ${lambda}, recovery ${recovery}, checkpoint cost ${checkpointCost}.`,
    );

    yield frame(
        1,
        -1,
        -1,
        `One segment of 1 unit is expected to take ${expectedSegment(1, lambda, recovery).toFixed(2)}; one of ${total} takes ${expectedSegment(total, lambda, recovery).toFixed(2)}.`,
        { e1: expectedSegment(1, lambda, recovery) },
    );

    dp[0] = 0;
    yield frame(2, 0, -1, "Base case: zero work takes zero time.", {}, new Map([["dp-0", "sorted"]]));

    for (let w = 1; w <= total; w += 1) {
        yield frame(3, w, -1, `Solve for ${w} units of work.`);

        dp[w] = expectedSegment(w, lambda, recovery);
        cut[w] = w;
        yield frame(
            4,
            w,
            w,
            `One unbroken segment: dp[${w}] = E(${w}) = ${dp[w].toFixed(2)}.`,
            { candidate: dp[w] },
            new Map([
                ["dp-" + w, "active"],
                ["cut-" + w, "comparing"],
            ]),
        );

        for (let s = 1; s < w; s += 1) {
            const candidate = expectedSegment(s, lambda, recovery) + checkpointCost + (dp[w - s] ?? 0);
            if (candidate < (dp[w] ?? Number.POSITIVE_INFINITY)) {
                dp[w] = candidate;
                cut[w] = s;
            }
            yield frame(
                5,
                w,
                s,
                `Checkpoint after ${s}: E(${s}) + ${checkpointCost} + dp[${w - s}] = ${candidate.toFixed(2)}; best is ${dp[w].toFixed(2)}.`,
                { segment: s, candidate, best: dp[w] },
                new Map([
                    ["dp-" + w, "active"],
                    ["cut-" + w, "comparing"],
                ]),
            );
        }

        yield frame(
            6,
            w,
            cut[w] ?? -1,
            `Record ${cut[w]} units before the next checkpoint for dp[${w}] = ${dp[w].toFixed(2)}.`,
            { best: dp[w], segment: cut[w] },
        );
    }

    const segments: number[] = [];
    const pathStates = new Map<string, EntityState>();
    for (let w = total; w > 0; w -= cut[w] ?? w) {
        const length = cut[w] ?? w;
        segments.push(length);
        pathStates.set(`cut-${w}`, "path");
    }
    yield frame(
        7,
        total,
        -1,
        `Backtrack gives segment lengths ${segments.join(", ")}.`,
        { segments },
        pathStates,
    );

    yield frame(
        8,
        0,
        -1,
        `Minimum expected completion time ${dp[total].toFixed(2)} for ${total} units.`,
        { answer: dp[total] },
        new Map([["dp-0", "sorted"]]),
    );
}

/** The checkpoint interval module, registered with the engine. */
const module: AlgorithmModule = {
    id: "checkpoint-interval-dp",
    name: "Optimal Checkpoint Interval",
    category: "dynamic-programming",
    complexity: { time: "O(T^2)", space: "O(T)" },
    defaultInput: { work: 12, failureRate: 0.08, recovery: 2, checkpointCost: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read total work T, failure rate lambda, recovery cost r, and checkpoint cost c",
        "E(s) <- (e^(lambda*s) - 1) * (r + 1/lambda), the expected time for s work between checkpoints",
        "dp[0] <- 0",
        "for w <- 1 to T",
        "dp[w] <- E(w), one unbroken segment with no checkpoint",
        "for s <- 1 to w-1: dp[w] <- min(dp[w], E(s) + c + dp[w-s])",
        "record the s that achieved dp[w]",
        "backtrack from T to list the optimal segment lengths",
        "done: dp[T] is the minimum expected completion time",
    ],
    education: {
        intuition:
            "Checkpointing trades protection for overhead: a short segment wastes time on frequent saves, while a long segment loses a lot of work after a failure. Because each segment restarts independently after a failure, the expected time of a whole plan is the sum of the segment costs plus the checkpoint costs, and the best plan is a shortest path over the amount of work completed.",
        invariants: [
            "dp[w] is nondecreasing in w.",
            "dp[w] never exceeds E(w), since skipping checkpoints is always allowed.",
            "cut[w] is the first segment length of an optimal plan for w units.",
        ],
        correctness:
            "The first checkpoint (or the end of the job) occurs after some s units. The expected time for that segment is E(s), followed by a checkpoint cost when work remains, and the rest is an optimal plan for w-s by induction. Every plan decomposes uniquely this way, so the minimum over s is exact. Backtracking follows the recorded choices of an optimal plan.",
        complexityRationale:
            "For each w up to T the inner loop tries every s below w, giving about T^2/2 segment evaluations, each in constant time. The dp and cut arrays each hold T+1 numbers.",
        uses: [
            "Tuning checkpoint frequency in long simulations and HPC jobs",
            "Placing database checkpoints to bound recovery time",
            "Teaching nonlinear segmentation dynamic programming",
        ],
        references: [
            "Young, A first order approximation to the optimum checkpoint interval, Communications of the ACM, 1974",
            "Daly, A higher order estimate of the optimum checkpoint interval for restart dumps, Future Generation Computer Systems, 2006",
        ],
        workedExample:
            "With lambda = 0.08, r = 2, and c = 1, one unit of work costs E(1) = 1.21 in expectation. Saving after every unit adds a checkpoint each time, so the DP settles on a longer segment where the failure risk and the save overhead balance, and its total is below both the never-checkpoint and the always-checkpoint plans.",
    },
};

export default module;
