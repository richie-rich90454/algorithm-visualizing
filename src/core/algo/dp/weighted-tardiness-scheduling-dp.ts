/**
 * weighted-tardiness-scheduling-dp.ts - Single-machine total weighted
 * tardiness by dynamic programming over job subsets.
 *
 * For a set S of jobs, the completion time of the last job scheduled is the
 * total processing time P(S), independent of the order inside S. If job j is
 * last, it adds w_j * max(0, P(S) - d_j) to the best cost of S minus j. This
 * gives
 *
 *   dp[S] = min over j in S of dp[S - j] + w_j * max(0, P(S) - d_j),
 *
 * which is exact because the cost of the last job depends only on the set
 * scheduled before it. The subset DP is exponential but is the standard exact
 * solution for the NP-hard weighted tardiness problem on small instances.
 *
 * Time: O(n * 2^n). Space: O(2^n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Job {
    p: number;
    d: number;
    w: number;
}

const DEFAULT_JOBS: Job[] = [
    { p: 3, d: 4, w: 2 },
    { p: 2, d: 6, w: 3 },
    { p: 4, d: 9, w: 1 },
    { p: 1, d: 5, w: 4 },
    { p: 3, d: 12, w: 2 },
];

function cleanJobs(raw: Job[] | undefined): Job[] {
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_JOBS;
    const jobs = raw.slice(0, 8).map((j) => ({
        p: Number.isFinite(j.p) ? Math.max(0, Math.floor(Number(j.p))) : 1,
        d: Number.isFinite(j.d) ? Math.max(0, Math.floor(Number(j.d))) : 5,
        w: Number.isFinite(j.w) ? Math.max(0, Math.floor(Number(j.w))) : 1,
    }));
    return jobs.length > 0 ? jobs : DEFAULT_JOBS;
}

const module: AlgorithmModule = {
    id: "weighted-tardiness-scheduling-dp",
    name: "Weighted Tardiness Scheduling (Subset DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n * 2^n)", space: "O(2^n)" },
    defaultInput: { jobs: DEFAULT_JOBS },
    visualType: "grid",
    run: function* run(input: unknown): Generator<VisualFrame, void, unknown> {
        const task = (input as { jobs?: Job[] } | null) ?? {};
        const jobs = cleanJobs(task.jobs);
        const n = jobs.length;
        const size = 1 << n;
        const total = new Array<number>(size).fill(0);
        for (let mask = 1; mask < size; mask += 1) {
            const bit = mask & -mask;
            const index = Math.log2(bit);
            total[mask] = (total[mask ^ bit] ?? 0) + (jobs[index]?.p ?? 0);
        }

        const dp = new Array<number>(size).fill(Number.POSITIVE_INFINITY);
        dp[0] = 0;
        const last = new Array<number>(size).fill(-1);

        let step = 0;
        const frame = (
            mask: number,
            description: string,
            line: number,
            extra: Record<string, number | string | boolean> = {},
        ): VisualFrame => {
            const entities: VisualEntity[] = [];
            for (let m = 0; m < size; m += 1) {
                const value = dp[m];
                const computed = Number.isFinite(value);
                const state: EntityState =
                    m === mask ? "active" : computed ? "sorted" : "idle";
                entities.push({
                    id: `cell-${m}`,
                    type: "cell" as const,
                    label: computed ? String(value) : ".",
                    value: computed ? value : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { mask: m, last: last[m] ?? -1 },
                });
            }
            return {
                stepNumber: step++,
                entities,
                edges: [],
                description,
                codeLineNumber: line,
                layout: "grid",
                meta: {
                    jobs: n,
                    mask,
                    completion: total[mask] ?? 0,
                    last: last[mask] ?? -1,
                    optimum: dp[size - 1] ?? Number.POSITIVE_INFINITY,
                    ...extra,
                },
            };
        };

        yield frame(0, `List ${n} jobs with processing times, due dates, and weights.`, 0);

        for (let mask = 1; mask < size; mask += 1) {
            yield frame(mask, `Subset ${mask.toString(2).padStart(n, "0")}: schedule these jobs next.`, 1);
            const completion = total[mask] ?? 0;
            yield frame(mask, `Every order of this subset finishes at time ${completion}.`, 2);

            let best = Number.POSITIVE_INFINITY;
            let bestJob = -1;
            let bestCandidate = Number.POSITIVE_INFINITY;
            for (let j = 0; j < n; j += 1) {
                const bit = 1 << j;
                if ((mask & bit) === 0) continue;
                const previous = dp[mask ^ bit] ?? Number.POSITIVE_INFINITY;
                if (!Number.isFinite(previous)) continue;
                const job = jobs[j]!;
                const tardy = Math.max(0, completion - job.d);
                const candidate = previous + job.w * tardy;
                if (candidate < best) {
                    best = candidate;
                    bestJob = j;
                    bestCandidate = candidate;
                }
            }
            if (bestJob >= 0) {
                const job = jobs[bestJob]!;
                yield frame(
                    mask,
                    `Try job ${bestJob} last: ${job.w} * max(0, ${completion} - ${job.d}) added to ${dp[mask ^ (1 << bestJob)]}.`,
                    3,
                    { job: bestJob, candidate: bestCandidate },
                );
                yield frame(
                    mask,
                    `Job ${bestJob} is tardy by ${Math.max(0, completion - job.d)} and contributes ${bestCandidate - (dp[mask ^ (1 << bestJob)] ?? 0)}.`,
                    4,
                    { job: bestJob, candidate: bestCandidate },
                );
            }
            dp[mask] = best;
            last[mask] = bestJob;
            yield frame(mask, `Store dp[${mask}] = ${best} with job ${bestJob} last.`, 5);
        }

        yield frame(
            size - 1,
            `Done: the minimum total weighted tardiness is ${dp[size - 1]}.`,
            6,
        );
    },
    pseudocode: [
        "list the jobs and their processing times",
        "for every nonempty subset of jobs",
        "the completion time of the subset is the sum of its processing times",
        "try each job in the subset as the one scheduled last",
        "add its weighted tardiness at that completion time",
        "keep the smallest total over all last jobs",
        "done: the value for the full set is the optimum",
    ],
    education: {
        intuition:
            "The last job in a subset finishes exactly when the whole subset is done, no matter how the earlier jobs were ordered. That makes the subset itself a sufficient state: once you know which jobs remain, the completion time is fixed, and only the choice of the last job matters. Filling subsets from small to large solves every case exactly once.",
        invariants: [
            "dp[S] is the minimum weighted tardiness of scheduling exactly the jobs in S.",
            "total[S] equals the sum of processing times in S.",
            "Every transition removes one job from S, so dependencies are already computed.",
        ],
        correctness:
            "Take an optimal schedule of S and look at its last job j. The earlier jobs form a schedule of S minus j, so its cost is at least dp[S - j], and j adds w_j max(0, total[S] - d_j). Therefore dp[S] is at least the minimum transition. Conversely every transition appends a valid last job to a valid schedule, so it is achievable. Induction on the subset size proves equality.",
        complexityRationale:
            "There are 2^n subsets and each tries at most n last jobs, so the time is O(n 2^n). The dp, total, and last arrays each hold 2^n entries, giving O(2^n) space.",
        uses: [
            "Exact benchmarks for tardiness heuristics in job shops",
            "Small-batch production sequencing with due dates",
            "Teaching the Held-Karp style subset dynamic program",
        ],
        references: [
            "Lawler, A pseudo-polynomial algorithm for sequencing jobs to minimize total weighted tardiness, Annals of Discrete Mathematics, 1977",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems, Chapter 3",
        ],
        workedExample:
            "For two jobs, A = (p 3, d 4, w 2) and B = (p 2, d 6, w 3), scheduling A then B gives A no tardiness and B finishes at 5 for no tardiness, total 0. Scheduling B then A gives B no tardiness and A finishes at 5, one unit late, for 2. The DP keeps 0.",
    },
};

export default module;
