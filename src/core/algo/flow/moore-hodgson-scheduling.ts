/**
 * moore-hodgson-scheduling.ts – Moore-Hodgson Algorithm (Minimize Tardy Jobs)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One machine must process a set of jobs, each with a processing time p and a
 * due date d. The goal is to maximize the number of jobs that finish on time
 * (equivalently, minimize the number that are late). Moore-Hodgson is exact:
 *
 *   1. Sort the jobs by due date (earliest due date first).
 *   2. Walk the list, adding jobs to a candidate set S and accumulating time t.
 *   3. Whenever t exceeds the current due date, drop the job with the largest
 *      processing time in S. Dropping the longest job frees the most time, and
 *      at most one job can be dropped per step.
 *
 * The final S is a maximum-cardinality on-time set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) with a heap, O(n²) with a linear scan for the maximum
 *   Space: O(n) for the sorted list and the candidate set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 lists the jobs in due-date order; the current job is YELLOW.
 *   - Jobs kept in S are GREEN, dropped jobs are RED.
 *   - Row 1 shows the running clock and the list of dropped jobs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Job {
    id: string;
    p: number;
    d: number;
}

const DEFAULT_JOBS: Job[] = [
    { id: "A", p: 3, d: 4 },
    { id: "B", p: 2, d: 5 },
    { id: "C", p: 1, d: 6 },
    { id: "D", p: 4, d: 9 },
    { id: "E", p: 2, d: 10 },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: Job[] } | null) ?? {};
    const jobs: Job[] = (task.jobs ?? DEFAULT_JOBS).map((job, index) => ({
        id: String(job.id ?? `J${index + 1}`),
        p: Math.max(0, Number(job.p) || 0),
        d: Math.max(0, Number(job.d) || 0),
    }));
    const n = jobs.length;

    const sorted = jobs
        .map((job, index) => ({ ...job, index }))
        .sort((x, y) => x.d - y.d || x.index - y.index);

    const states = new Map<string, EntityState>();
    const tardy: Job[] = [];
    let clock = 0;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        sorted.forEach((job, position) => {
            out.push({
                id: `job-${job.index}`,
                type: "cell",
                label: `${job.id} p${job.p} d${job.d}`,
                value: job.id,
                state: states.get(`job-${job.index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: position, p: job.p, d: job.d },
            });
        });
        out.push({
            id: "clock",
            type: "cell",
            label: `t=${clock}`,
            value: clock,
            state: "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: 0 },
        });
        tardy.forEach((job, position) => {
            out.push({
                id: `tardy-${position}`,
                type: "cell",
                label: job.id,
                value: job.id,
                state: "error",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: position + 1 },
            });
        });
        return out;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    if (n === 0) {
        yield snap("No jobs – nothing to schedule.", 5, { onTime: 0, tardy: 0 });
        return;
    }

    yield snap(
        `Sort ${n} jobs by due date; the earliest deadline is handled first.`,
        0,
        { jobs: n },
    );

    yield snap(
        `Candidate set S is empty and the clock is t = 0.`,
        1,
        { t: 0, onTime: 0, tardy: 0 },
    );

    const pool: Job[] = [];
    for (const job of sorted) {
        states.set(`job-${job.index}`, "comparing");
        pool.push(job);
        clock += job.p;
        states.set(`job-${job.index}`, "sorted");
        yield snap(
            `Add ${job.id} (p=${job.p}) – completion time is now ${clock}, due date ${job.d}.`,
            2,
            { t: clock, onTime: pool.length, tardy: tardy.length },
        );

        if (clock > job.d) {
            let best = 0;
            for (let i = 1; i < pool.length; i += 1) {
                if ((pool[i]?.p ?? 0) > (pool[best]?.p ?? 0)) {
                    best = i;
                }
            }
            const removed = pool.splice(best, 1)[0];
            if (removed) {
                tardy.push(removed);
                clock -= removed.p;
                states.set(`job-${(removed as Job & { index: number }).index}`, "error");
                yield snap(
                    `Overdue at due date ${job.d} – drop the longest job ${removed.id} (p=${removed.p}), leaving t = ${clock}.`,
                    3,
                    { t: clock, onTime: pool.length, tardy: tardy.length },
                );
            }
            clock = pool.reduce((sum, kept) => sum + kept.p, 0);
            yield snap(
                `Recompute the clock from the jobs still in S: t = ${clock}.`,
                4,
                { t: clock, onTime: pool.length, tardy: tardy.length },
            );
        }
    }

    yield snap(
        `Done – ${pool.length} jobs finish on time (${pool.map((j) => j.id).join(", ") || "none"}) and ${tardy.length} are tardy (${tardy.map((j) => j.id).join(", ") || "none"}).`,
        5,
        { t: clock, onTime: pool.length, tardy: tardy.length },
    );
}

const module: AlgorithmModule = {
    id: "moore-hodgson-scheduling",
    name: "Moore-Hodgson Scheduling",
    category: "flow",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { jobs: DEFAULT_JOBS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: sort jobs by nondecreasing due date",
        "keep an on-time set S and a running completion time t ← 0",
        "for each job j in due-date order: t ← t + p[j] and add j to S",
        "if t > d[j]: remove the job with the largest p from S",
        "t ← sum of processing times still in S",
        "done: S is a maximum on-time set, so |jobs| − |S| jobs are tardy",
    ],
    education: {
        intuition:
            "Scheduling the earliest deadlines first is the natural way to avoid lateness. When that order still overshoots a due date, something must be sacrificed. Dropping the longest job frees the most time for the remaining jobs, and it costs only one job, so it is always the best trade.",
        invariants: [
            "Before each job, S is a feasible on-time set that finishes before the current due date.",
            "After a drop, t equals the total processing time of S.",
            "The number of dropped jobs never exceeds the number of overruns processed so far.",
        ],
        correctness:
            "Suppose the earliest due date at which a set becomes infeasible is d. Any feasible on-time set among the jobs seen so far must omit at least one job, so its size is at most |S|. Dropping the longest job yields a set of exactly that size that is still feasible, because removing the maximum processing time minimizes the new completion time. Induction over the sorted jobs shows that S is maximum at every prefix, and the final prefix is all jobs.",
        complexityRationale:
            "Sorting costs O(n log n). Finding the longest job in S costs O(n) per drop with a linear scan, and there is at most one drop per job, so the scan version is O(n²); a binary max-heap lowers this to O(n log n). The candidate set and the dropped list hold O(n) jobs.",
        uses: [
            "Single-machine production planning with due dates",
            "Maximizing on-time deliveries when lateness is the only penalty",
            "A subroutine in more elaborate tardiness heuristics",
        ],
        references: [
            "J. M. Moore, An n Job, One Machine Sequencing Algorithm for Minimizing the Number of Late Jobs, Management Science, 1968",
            "M. L. Pinedo, Scheduling: Theory, Algorithms, and Systems, single-machine chapter",
        ],
        workedExample:
            "Jobs A(3,4), B(2,5), C(1,6), D(4,9), E(2,10) in due-date order. After A, B, C the clock is 6. Adding D makes it 10 > 9, so D (the longest, p=4) is dropped and t returns to 6. Adding E gives 8 ≤ 10. Four jobs stay on time and only D is tardy.",
    },
};

export default module;
