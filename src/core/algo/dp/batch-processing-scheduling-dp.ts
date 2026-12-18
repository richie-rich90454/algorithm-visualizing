/**
 * batch-processing-scheduling-dp.ts - Optimal batch scheduling on one machine.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single machine processes jobs in a fixed order. Jobs are grouped into
 * contiguous batches, and every batch pays a setup time S before its work
 * starts. All jobs in a batch finish together when the batch completes, so a
 * job's completion time includes every batch before it plus its own batch.
 *
 * Let P[i] be the prefix sum of processing times. If the last batch holds
 * jobs j+1..i, it takes
 *
 *   D = S + (P[i] - P[j])
 *
 * and every one of the remaining n-j jobs waits D longer. The recurrence is
 *
 *   dp[0] = 0
 *   dp[i] = min over 0 <= j < i of dp[j] + D * (n - j)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds prefix sums, row 1 holds dp values, row 2 holds job times.
 *   - The batch under test is YELLOW (comparing), the split point is PINK
 *     (highlight), and a finished dp entry is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The multiplier n-j counts the jobs whose completion time this batch
 *     delays, not just the jobs inside the batch.
 *   - More batches trade setup time against waiting time, so neither extreme
 *     is always optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function normalizeJobs(raw: unknown): number[] {
    if (!Array.isArray(raw)) return [3, 1, 4, 2];
    const jobs = raw
        .map((entry) => Number(entry))
        .filter((entry) => Number.isFinite(entry) && entry > 0)
        .map((entry) => Math.floor(entry))
        .slice(0, 10);
    return jobs.length > 0 ? jobs : [3, 1, 4, 2];
}

/**
 * Build the three display rows.
 *
 * @param prefix Prefix sums of the job times, length n+1.
 * @param dp Current dp values, length n+1 (Infinity shown as a dot).
 * @param jobs The processing times.
 * @param states Optional "row,col" to state overrides.
 * @returns Grid cell entities.
 */
function makeCells(
    prefix: number[],
    dp: number[],
    jobs: number[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const rows: Array<Array<number | string>> = [
        prefix,
        dp.map((value) => (Number.isFinite(value) ? value : "·")),
        Array.from({ length: prefix.length }, (_, col) => (col === 0 ? "S" : (jobs[col - 1] ?? "·"))),
    ];
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: String(value),
                value: typeof value === "number" ? value : String(value),
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The batch scheduling generator.
 *
 * @param input `{ jobs, setup }` - processing times and the setup time.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: unknown; setup?: unknown } | null) ?? {};
    const jobs = normalizeJobs(task.jobs);
    const setup = clampInt(task.setup, 2, 0, 9);
    const n = jobs.length;

    const prefix = [0];
    for (let i = 0; i < n; i += 1) prefix.push((prefix[i] ?? 0) + (jobs[i] ?? 0));

    const dp = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    const split = new Array<number>(n + 1).fill(-1);
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(prefix, dp, jobs, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, setup, ...meta },
    });

    yield frame(
        0,
        new Map(),
        `Set up ${n} jobs, setup time ${setup}, and dp[0] = 0; all later entries start unreachable.`,
        { jobs: [...jobs], prefix: [...prefix] },
    );

    yield frame(
        1,
        new Map([["1,0", "sorted"]]),
        "Base case: zero jobs need zero time, so dp[0] = 0.",
        { i: 0, dp: 0 },
    );

    for (let i = 1; i <= n; i += 1) {
        yield frame(
            1,
            new Map([[`1,${i}`, "active"]]),
            `Solve prefix ${i}: choose where the last batch starts.`,
            { i },
        );

        for (let j = 0; j < i; j += 1) {
            const duration = setup + (prefix[i] ?? 0) - (prefix[j] ?? 0);
            const candidate = (dp[j] ?? 0) + duration * (n - j);
            const batchStates = new Map<string, EntityState>([
                [`0,${j}`, "highlight"],
                [`0,${i}`, "highlight"],
                [`1,${j}`, "sorted"],
                [`1,${i}`, "comparing"],
            ]);
            for (let col = j + 1; col <= i; col += 1) batchStates.set(`2,${col}`, "comparing");

            yield frame(
                2,
                batchStates,
                `Try a last batch of jobs ${j + 1}..${i}: it starts at prefix ${j}.`,
                { i, j },
            );

            yield frame(
                3,
                batchStates,
                `Batch time = setup ${setup} + work ${(prefix[i] ?? 0) - (prefix[j] ?? 0)} = ${duration}.`,
                { i, j, duration },
            );

            yield frame(
                4,
                batchStates,
                `dp[${j}] = ${dp[j]} plus ${duration} x ${n - j} waiting jobs gives ${candidate}.`,
                { i, j, candidate },
            );

            if (candidate < (dp[i] ?? Number.POSITIVE_INFINITY)) {
                dp[i] = candidate;
                split[i] = j;
                yield frame(
                    5,
                    new Map([
                        [`1,${i}`, "sorted"],
                        [`1,${j}`, "highlight"],
                    ]),
                    `New best for prefix ${i}: split at ${j}, dp[${i}] = ${candidate}.`,
                    { i, j, dp: candidate },
                );
            }
        }
    }

    const batches: Array<[number, number]> = [];
    let cursor = n;
    while (cursor > 0) {
        const start = split[cursor] ?? 0;
        batches.push([start + 1, cursor]);
        cursor = start;
    }
    batches.reverse();

    const answer = dp[n] ?? 0;
    const finalStates = new Map<string, EntityState>();
    for (let col = 0; col <= n; col += 1) finalStates.set(`1,${col}`, "sorted");
    yield frame(
        6,
        finalStates,
        `Walk the stored splits back: ${batches.map(([a, b]) => `[${a}..${b}]`).join(" ")}.`,
        { batches: batches.map(([a, b]) => `${a}-${b}`), answer },
    );

    yield frame(
        7,
        finalStates,
        `Done: the minimum total completion time is ${answer}.`,
        { answer, batches: batches.map(([a, b]) => `${a}-${b}`) },
    );
}

/** The batch scheduling module, registered with the engine. */
const module: AlgorithmModule = {
    id: "batch-processing-scheduling-dp",
    name: "Batch Processing Scheduling",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { jobs: [3, 1, 4, 2], setup: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the job list, prefix sums, and dp[0] <- 0",
        "for i <- 1 to n: dp[i] is the best total completion time for the first i jobs",
        "  for j <- 0 to i-1: try one last batch holding jobs j+1..i",
        "    batch time D <- setup + (prefix[i] - prefix[j])",
        "    all n-j remaining jobs wait D, so candidate <- dp[j] + D * (n - j)",
        "    keep the smallest candidate and remember the split j",
        "dp[n] is the minimum total completion time; walk the splits back to list the batches",
        "done: report dp[n] and the optimal batches",
    ],
    education: {
        intuition:
            "Adding a batch at the end costs its setup plus its work for every job still unscheduled, because all of them finish later. The DP decides the last batch's start point using the best cost already known for the jobs before it, so each prefix reuses the optimum of a shorter prefix.",
        invariants: [
            "dp[i] is the minimum total completion time of the first i jobs plus the waiting it imposes on the remaining n-i jobs.",
            "dp[i] is nondecreasing in i for the chosen optimal batches.",
            "split[i] records the start of the last batch used by dp[i].",
        ],
        correctness:
            "Take an optimal schedule for the first i jobs. Its last batch covers some j+1..i. Removing that batch leaves a schedule for the first j jobs whose cost is at least dp[j], and the last batch adds exactly (S + P[i] - P[j]) * (n - j) because every remaining job is delayed by that batch. The recurrence tries every possible j, so it is no worse than the optimum; conversely each candidate is the cost of a real schedule, so it cannot beat the optimum. Induction on i proves equality.",
        complexityRationale:
            "There are n prefixes and each examines at most n split points, giving O(n²) time. Only the prefix sums, the dp row, and the split row are kept, so space is O(n).",
        uses: [
            "Manufacturing cells that share a setup between consecutive jobs",
            "Disk and database write batching where each flush has a fixed cost",
            "Cloud job grouping when a warm start is cheaper than a cold start per task",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, chapter on dynamic programming",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems, Springer",
            "Potts and Kovalyov, 'Scheduling with batching: a review', European Journal of Operational Research, 2000",
        ],
        workedExample:
            "Jobs [3, 1, 4, 2] with setup 2: keeping one batch costs 2 + 10 = 12 for the first job and delays everyone, while splitting into [3, 1] and [4, 2] pays two setups but lets the short jobs finish early. The DP compares every split and returns the cheapest total completion time.",
    },
};

export default module;
