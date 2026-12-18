/**
 * instruction-scheduling-dp.ts - Precedence-constrained scheduling by subset DP.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A set of jobs has processing times, weights, and precedence constraints.
 * A schedule is any topological order; job v finishes at C(v) and contributes
 * w(v) * C(v). Minimizing the total weighted completion time is NP-hard, but
 * for n jobs it has an exact subset DP:
 *
 *   dp[S] = minimum weighted completion time after scheduling exactly S,
 *   t(S)  = sum of processing times in S,
 *
 *   dp[S | 1<<v] = min(dp[S | 1<<v],
 *                      dp[S] + w[v] * (t(S) + p[v]))
 *
 * for every job v whose predecessors all lie in S. Masks are processed in
 * increasing numeric order, and every transition goes to a larger mask, so
 * each state is final before it is read. The parent array recovers the order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * n)
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a subset mask; the first n columns show its job bits.
 *   - The dp column holds the best cost and the t column holds the elapsed time.
 *   - The mask being expanded is YELLOW (comparing), the target is BLUE
 *     (active), and an improved target is PINK (highlight).
 *   - The final schedule is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only ideals (downward-closed masks) are reachable, so cycles leave the
 *     full mask at infinity.
 *   - On one machine without precedence every order has the same makespan,
 *     but weighted completion time still depends on the order.
 *   - The parent of a mask is the last job added to it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Job {
    p: number;
    w: number;
}

interface Input {
    jobs?: Job[];
    precedences?: Array<[number, number]>;
}

interface Marks {
    header?: Map<number, EntityState>;
    mask?: Map<number, EntityState>;
    bit?: Map<string, EntityState>;
    dp?: Map<number, EntityState>;
    time?: Map<number, EntityState>;
}

function fmt(value: number): string {
    return Number.isFinite(value) ? String(Math.round(value)) : ".";
}

/**
 * Build the subset table: job bits, dp value, and elapsed time per mask.
 *
 * @param dp Best cost per mask.
 * @param time Elapsed processing time per mask.
 * @param jobs The job list.
 * @param n Number of jobs.
 * @param marks Optional state overrides.
 * @returns Cell entities carrying row/col metadata.
 */
function makeEntities(
    dp: number[],
    time: number[],
    jobs: Job[],
    n: number,
    marks: Marks = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const masks = 1 << n;

    for (let v = 0; v < n; v += 1) {
        entities.push({
            id: `hdr-${v}`,
            type: "cell",
            label: `j${v}`,
            value: v,
            state: marks.header?.get(v) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: v, kind: "header" },
        });
    }
    entities.push({
        id: "hdr-dp",
        type: "cell",
        label: "dp",
        value: "dp",
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: n, kind: "header" },
    });
    entities.push({
        id: "hdr-time",
        type: "cell",
        label: "t",
        value: "t",
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: n + 1, kind: "header" },
    });

    for (let mask = 0; mask < masks; mask += 1) {
        for (let v = 0; v < n; v += 1) {
            const bit = (mask >> v) & 1;
            entities.push({
                id: `bit-${mask}-${v}`,
                type: "cell",
                label: String(bit),
                value: bit,
                state: marks.bit?.get(`${mask},${v}`) ?? (bit === 1 ? "visited" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: mask + 1, col: v, kind: "bit" },
            });
        }
        const cost = dp[mask] ?? Infinity;
        entities.push({
            id: `dp-${mask}`,
            type: "cell",
            label: fmt(cost),
            value: Number.isFinite(cost) ? cost : ".",
            state: marks.dp?.get(mask) ?? (Number.isFinite(cost) ? "visited" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: mask + 1, col: n, kind: "dp" },
        });
        entities.push({
            id: `time-${mask}`,
            type: "cell",
            label: String(time[mask] ?? 0),
            value: time[mask] ?? 0,
            state: marks.time?.get(mask) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: mask + 1, col: n + 1, kind: "time" },
        });
    }
    return entities;
}

/**
 * The scheduling generator.
 *
 * @param input `{ jobs, precedences }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawJobs = task.jobs ?? [
        { p: 3, w: 2 },
        { p: 2, w: 3 },
        { p: 4, w: 1 },
        { p: 1, w: 4 },
    ];
    const jobs = rawJobs.slice(0, 6).map((job) => ({
        p: Math.max(1, Math.min(9, Math.floor(Number(job.p)))),
        w: Math.max(1, Math.min(9, Math.floor(Number(job.w)))),
    }));
    const n = jobs.length;
    const masks = 1 << n;
    const precedences = (
        task.precedences ?? [
            [0, 2],
            [1, 2],
            [2, 3],
        ]
    ).filter(([a, b]) => a !== b && a >= 0 && b >= 0 && a < n && b < n);

    const predMask = new Array<number>(n).fill(0);
    for (const [a, b] of precedences) {
        predMask[b] = (predMask[b] ?? 0) | (1 << (a ?? 0));
    }

    const time = new Array<number>(masks).fill(0);
    for (let mask = 1; mask < masks; mask += 1) {
        const low = mask & -mask;
        const index = 31 - Math.clz32(low);
        time[mask] = (time[mask ^ low] ?? 0) + (jobs[index]?.p ?? 0);
    }

    const dp = new Array<number>(masks).fill(Infinity);
    dp[0] = 0;
    const parent = new Array<number>(masks).fill(-1);

    const rows = masks + 1;
    const cols = n + 2;

    let step = 0;
    const frame = (
        codeLine: number,
        description: string,
        marks: Marks = {},
        meta: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(dp, time, jobs, n, marks),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid",
        meta: { rows, cols, jobs: n, ...meta },
    });

    yield frame(
        0,
        `${n} job(s) with precedence constraints; dp[mask] is the best weighted completion cost.`,
        {},
        {
            answer: n === 0 ? 0 : -1,
        },
    );

    yield frame(
        1,
        "Base: the empty schedule has cost 0 and elapsed time 0.",
        {
            dp: new Map<number, EntityState>([[0, "highlight"]]),
            time: new Map<number, EntityState>([[0, "highlight"]]),
        },
        { mask: 0, cost: 0 },
    );

    for (let mask = 0; mask < masks; mask += 1) {
        yield frame(
            2,
            `Mask ${mask.toString(2).padStart(n, "0")}: expand it in increasing mask order.`,
            {
                mask: new Map<number, EntityState>([[mask, "comparing"]]),
            },
            { mask },
        );

        const cost = dp[mask] ?? Infinity;
        if (!Number.isFinite(cost)) {
            continue;
        }

        yield frame(
            1,
            `dp[${mask}] = ${Math.round(cost)} after ${time[mask] ?? 0} time unit(s).`,
            {
                dp: new Map<number, EntityState>([[mask, "active"]]),
            },
            { mask, cost, elapsed: time[mask] ?? 0 },
        );

        yield frame(
            3,
            `Elapsed time t(${mask}) = ${time[mask] ?? 0}; the next job finishes at t + p.`,
            {
                time: new Map<number, EntityState>([[mask, "active"]]),
            },
            { mask, elapsed: time[mask] ?? 0 },
        );

        for (let v = 0; v < n; v += 1) {
            if ((mask & (1 << v)) !== 0) {
                continue;
            }
            if (((predMask[v] ?? 0) & ~mask) !== 0) {
                continue;
            }
            const target = mask | (1 << v);
            const job = jobs[v];
            if (!job) {
                continue;
            }
            yield frame(
                4,
                `Job ${v} is ready: all predecessors lie in ${mask.toString(2).padStart(n, "0")}.`,
                {
                    bit: new Map<string, EntityState>([[`${mask},${v}`, "active"]]),
                    mask: new Map<number, EntityState>([[target, "active"]]),
                },
                { mask, job: v, target },
            );

            const candidate = cost + job.w * ((time[mask] ?? 0) + job.p);
            yield frame(
                5,
                `Candidate dp[${target}] = ${Math.round(cost)} + ${job.w} * ${(time[mask] ?? 0) + job.p} = ${Math.round(candidate)}.`,
                {
                    dp: new Map<number, EntityState>([[target, "comparing"]]),
                    bit: new Map<string, EntityState>([[`${mask},${v}`, "active"]]),
                },
                { mask, job: v, target, candidate },
            );

            const previous = dp[target] ?? Infinity;
            if (candidate < previous) {
                dp[target] = candidate;
                parent[target] = v;
                yield frame(
                    5,
                    `dp[${target}] improves from ${fmt(previous)} to ${Math.round(candidate)} via job ${v}.`,
                    {
                        dp: new Map<number, EntityState>([[target, "highlight"]]),
                    },
                    { mask, job: v, target, cost: candidate },
                );
            }
        }
    }

    const full = masks - 1;
    const answer = dp[full] ?? Infinity;
    const order: number[] = [];
    const pathMarks = new Map<number, EntityState>();
    let mask = full;
    while (mask > 0) {
        pathMarks.set(mask, "sorted");
        const v = parent[mask] ?? -1;
        if (v < 0) {
            break;
        }
        order.unshift(v);
        mask ^= 1 << v;
    }

    yield frame(
        6,
        Number.isFinite(answer)
            ? `Minimum weighted completion time ${Math.round(answer)} for order ${order.join(" -> ")}.`
            : "No feasible schedule: the precedence graph contains a cycle.",
        { dp: pathMarks },
        { answer: Number.isFinite(answer) ? answer : -1, order: order.join(" ") },
    );
}

const module: AlgorithmModule = {
    id: "instruction-scheduling-dp",
    name: "Instruction Scheduling (Weighted Completion DP)",
    category: "dynamic-programming",
    complexity: { time: "O(2ⁿ·n)", space: "O(2ⁿ)" },
    defaultInput: {
        jobs: [
            { p: 3, w: 2 },
            { p: 2, w: 3 },
            { p: 4, w: 1 },
            { p: 1, w: 4 },
        ],
        precedences: [
            [0, 2],
            [1, 2],
            [2, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0] <- 0 and dp[S] <- infinity for every nonempty subset S",
        "dp[S] is the minimum total weighted completion time after scheduling exactly S",
        "process masks in increasing numeric order so every predecessor is final",
        "t(S) <- sum of processing times of jobs in S; the next job finishes at t(S) + p",
        "for each job v not in S whose predecessors all lie in S: it is ready",
        "candidate <- dp[S] + w[v] * (t(S) + p[v]); dp[S | 1<<v] <- min(...); keep the best predecessor",
        "answer <- dp[all jobs], then backtrack the optimal schedule",
    ],
    education: {
        intuition:
            "Scheduling with precedence constraints is a sequence of subset decisions: after some set S of jobs is done, any job whose prerequisites are inside S may go next. Its completion time is the total processing time of S plus its own duration, so its weighted cost is known immediately. The DP stores the best cost for every reachable subset and relaxes every ready job. Because adding a job only grows the mask, increasing mask order visits every state after all its predecessors.",
        invariants: [
            "dp[S] is the minimum weighted completion cost over all topological orders of S.",
            "Only ideals S, closed under predecessors, are reachable with finite cost.",
            "time[S] is the sum of processing times in S, independent of the order.",
            "The parent of a mask is the last job added to it.",
        ],
        correctness:
            "Take an optimal order of S|{v} ending in v. Removing v leaves an order of S, and every predecessor of v lies in S. Its cost is the cost of that order plus w[v]*(t(S)+p[v]). The DP tries every ready v from every S, so by induction it finds the optimum for every reachable mask. If the full mask stays at infinity, no topological order exists, which happens exactly when the precedence graph has a cycle.",
        complexityRationale:
            "There are 2^n masks and each scans at most n ready jobs, so the time is O(2^n * n). The dp, parent, and time arrays each hold 2^n entries, and every frame copies the display table.",
        uses: [
            "Compiler instruction scheduling within basic blocks",
            "Single-machine scheduling with precedence constraints",
            "Project task sequencing with weighted completion costs",
            "Workflow ordering with prerequisite steps",
        ],
        references: [
            "Lawler, E. L., 'Sequencing jobs to minimize total weighted completion time subject to precedence constraints', Annals of Discrete Mathematics 2, 1978",
            "Cormen, T. H. et al., Introduction to Algorithms, 4th ed., MIT Press, Chapter 14 (Dynamic Programming)",
            "Pinedo, M. L., Scheduling: Theory, Algorithms, and Systems, 5th ed., Springer",
        ],
        workedExample:
            "With two independent jobs p=2,w=3 and p=1,w=4, the DP compares both orders. Job 0 first finishes at 2 and costs 3*2, then job 1 finishes at 3 and costs 4*3, for 18. Job 1 first finishes at 1 and costs 4*1, then job 0 finishes at 3 and costs 3*3, for 13. The full-mask minimum is 13, and the parent links recover order 1 then 0.",
    },
};

export default module;
