/**
 * job-shop-scheduling.ts - Job Shop Scheduling (Branch and Bound)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the job shop problem every job is a fixed sequence of operations, each
 * running for a given time on a given machine. Operations of one job cannot
 * overlap, and a machine runs one operation at a time. The goal is to minimize
 * the makespan. This module searches the space of operation orders with depth
 * first branch and bound: it schedules the next operation of some job as early
 * as possible, prunes when a lower bound cannot beat the best known schedule,
 * and records improvements at complete leaves.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! / (n1! n2! ...)) worst case, exponential in general
 *   Space: O(number of operations)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A cell per scheduled operation, one row per machine, column = start time.
 *   - The operation just placed is YELLOW (comparing).
 *   - The recorded best schedule is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The machine and job ready times are the entire scheduling state.
 *   - The lower bound uses remaining work per machine and per job.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Operation = [machine: number, duration: number];
type Job = Operation[];
type Placed = { job: number; op: number; machine: number; start: number; duration: number };

/**
 * The Job Shop generator.
 *
 * @param input `{ jobs }` where each job is an ordered list of
 *        `[machine, duration]` operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: Job[] } | null) ?? {};
    const jobs: Job[] = task.jobs ?? [
        [
            [0, 3],
            [1, 2],
            [2, 2],
        ],
        [
            [0, 2],
            [2, 1],
            [1, 4],
        ],
        [
            [1, 4],
            [2, 3],
            [0, 2],
        ],
    ];
    const machineCount = jobs.reduce(
        (m, job) => Math.max(m, ...job.map(([machine]) => machine + 1)),
        0,
    );

    const nextOp = jobs.map(() => 0);
    const jobReady = jobs.map(() => 0);
    const machineReady = new Array<number>(machineCount).fill(0);
    const schedule: Placed[] = [];

    // A greedy dispatch gives the search an initial upper bound.
    const greedyMachine = new Array<number>(machineCount).fill(0);
    const greedyJob = jobs.map(() => 0);
    const greedyNext = jobs.map(() => 0);
    const greedySchedule: Placed[] = [];
    for (let placed = 0; placed < jobs.reduce((n, job) => n + job.length, 0); placed += 1) {
        let bestJob = -1;
        let bestStart = Infinity;
        for (let job = 0; job < jobs.length; job += 1) {
            const op = greedyNext[job] ?? 0;
            const entry = jobs[job]?.[op];
            if (!entry) {
                continue;
            }
            const start = Math.max(greedyJob[job] ?? 0, greedyMachine[entry[0]] ?? 0);
            if (start < bestStart) {
                bestStart = start;
                bestJob = job;
            }
        }
        if (bestJob < 0) {
            break;
        }
        const op = greedyNext[bestJob] ?? 0;
        const [machine, duration] = jobs[bestJob]?.[op] ?? [0, 0];
        greedySchedule.push({ job: bestJob, op, machine, start: bestStart, duration });
        greedyJob[bestJob] = bestStart + duration;
        greedyMachine[machine] = bestStart + duration;
        greedyNext[bestJob] = op + 1;
    }
    let best = Math.max(...greedyMachine, ...greedyJob);
    let bestSchedule: Placed[] = greedySchedule;

    let step = 0;
    let nodes = 0;
    let pruned = 0;
    let active: Placed | null = null;

    const remainingWork = (): number[] => {
        const work = new Array<number>(machineCount).fill(0);
        for (let job = 0; job < jobs.length; job += 1) {
            for (let op = nextOp[job] ?? 0; op < (jobs[job]?.length ?? 0); op += 1) {
                const [machine, duration] = jobs[job]?.[op] ?? [0, 0];
                work[machine] = (work[machine] ?? 0) + duration;
            }
        }
        return work;
    };

    const lowerBound = (): number => {
        const work = remainingWork();
        let bound = Math.max(...machineReady, ...jobReady, 0);
        for (let machine = 0; machine < machineCount; machine += 1) {
            bound = Math.max(bound, (machineReady[machine] ?? 0) + (work[machine] ?? 0));
        }
        for (let job = 0; job < jobs.length; job += 1) {
            let tail = 0;
            for (let op = nextOp[job] ?? 0; op < (jobs[job]?.length ?? 0); op += 1) {
                tail += jobs[job]?.[op]?.[1] ?? 0;
            }
            bound = Math.max(bound, (jobReady[job] ?? 0) + tail);
        }
        return bound;
    };

    const cells = (placed: Placed[], bestCells = false): VisualEntity[] =>
        placed.map((entry) => ({
            id: `op-${entry.job}-${entry.op}`,
            type: "cell" as const,
            label: `J${entry.job + 1}O${entry.op + 1}`,
            value: entry.duration,
            state: bestCells
                ? ("sorted" as const)
                : active && active.job === entry.job && active.op === entry.op
                  ? ("comparing" as const)
                  : ("active" as const),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: entry.machine,
                col: entry.start,
                duration: entry.duration,
                job: entry.job,
            },
        }));

    const frame = (line: number, description: string, placed = schedule): VisualFrame => ({
        stepNumber: step,
        entities: cells(placed),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            makespan: placed.reduce((m, entry) => Math.max(m, entry.start + entry.duration), 0),
            best,
            nodes,
            pruned,
        },
    });

    // Frame 0: the instance and the greedy upper bound.
    yield frame(
        0,
        `Job shop with ${jobs.length} jobs on ${machineCount} machines - greedy schedule gives an initial makespan ${best}.`,
        [],
    );
    step += 1;

    function* dfs(): Generator<VisualFrame, void, unknown> {
        nodes += 1;
        const done = jobs.every((job, index) => (nextOp[index] ?? 0) >= job.length);
        if (done) {
            const makespan = Math.max(...machineReady, ...jobReady, 0);
            if (makespan < best) {
                best = makespan;
                bestSchedule = schedule.map((entry) => ({ ...entry }));
                yield frame(2, `Complete schedule with makespan ${makespan} - new best.`);
                step += 1;
            }
            return;
        }

        for (let job = 0; job < jobs.length; job += 1) {
            const op = nextOp[job] ?? 0;
            const entry = jobs[job]?.[op];
            if (!entry) {
                continue;
            }
            const [machine, duration] = entry;
            const start = Math.max(jobReady[job] ?? 0, machineReady[machine] ?? 0);

            yield frame(
                1,
                `Branch on job ${job + 1}, operation ${op + 1} (machine ${machine + 1}).`,
            );
            step += 1;

            const placed: Placed = { job, op, machine, start, duration };
            active = placed;
            schedule.push(placed);
            nextOp[job] = op + 1;
            jobReady[job] = start + duration;
            machineReady[machine] = start + duration;

            yield frame(
                1,
                `Schedule J${job + 1}O${op + 1} on machine ${machine + 1} at time ${start}.`,
            );
            step += 1;
            yield frame(
                1,
                `Machine ${machine + 1} and job ${job + 1} are ready at ${start + duration}.`,
            );
            step += 1;

            const bound = lowerBound();
            if (bound >= best) {
                pruned += 1;
                yield frame(
                    1,
                    `Lower bound ${bound} cannot beat the best ${best} - prune this branch.`,
                );
                step += 1;
            } else {
                yield* dfs();
            }

            // Undo and try the next job.
            schedule.pop();
            nextOp[job] = op;
            const previous = schedule.reduce(
                (ready, item) => {
                    const machineEnd =
                        item.machine === machine
                            ? Math.max(ready.machine, item.start + item.duration)
                            : ready.machine;
                    const jobEnd =
                        item.job === job
                            ? Math.max(ready.job, item.start + item.duration)
                            : ready.job;
                    return { machine: machineEnd, job: jobEnd };
                },
                { machine: 0, job: 0 },
            );
            machineReady[machine] = previous.machine;
            jobReady[job] = previous.job;
            active = null;
            yield frame(3, `Backtrack from J${job + 1}O${op + 1}.`);
            step += 1;
        }
    }

    yield* dfs();

    yield frame(
        4,
        `Optimal makespan ${best} after ${nodes} node(s) and ${pruned} prune(s).`,
        bestSchedule,
    );
}

/** The Job Shop module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A job shop is a set of jobs, each a chain of operations on specific machines. Because a job's operations are ordered and a machine serves one operation at a time, the only state needed is when each job and each machine becomes free. Branch and bound tries the next operation of each job, prunes branches whose optimistic completion cannot beat the best schedule, and backtracks otherwise.",
        invariants: [
            "Every scheduled operation starts after its job's previous operation and after the machine is free.",
            "The best makespan never increases during the search.",
            "The lower bound never exceeds the true completion time of any extension of the partial schedule.",
        ],
        correctness:
            "The search enumerates every possible operation order that respects job precedence, so it contains an optimal schedule. Each partial schedule is feasible by construction. A branch is pruned only when an admissible lower bound is at least the best known makespan, so no optimal schedule is discarded. When the search ends, the best recorded schedule is optimal.",
        complexityRationale:
            "The number of complete orderings is the multinomial coefficient of the operation counts, which is exponential; the bound prunes many of them but cannot remove the worst case. Each node costs O(operations) to update and bound, and the recursion stores one partial schedule, so space is linear in the number of operations.",
        uses: [
            "Manufacturing and production planning",
            "Compiler instruction scheduling",
            "Exact benchmarks for scheduling heuristics",
        ],
        references: [
            'Giffler and Thompson, "Algorithms for Solving Production-Scheduling Problems", Operations Research 1960',
            "Pinedo, Scheduling: Theory, Algorithms, and Systems, 2016",
        ],
        workedExample:
            "Three jobs on three machines can be ordered in 9!/(3! 3! 3!) = 1680 ways. The greedy dispatch might finish at time 12, while the search finds a schedule at time 11 by delaying a job whose machine would otherwise sit idle. The lower bound at a partial node adds the remaining work on each machine to its ready time, which prunes any branch that cannot beat 11.",
    },
    id: "job-shop-scheduling",
    name: "Job Shop Scheduling",
    category: "flow",
    complexity: { time: "O(n! / ∏ nᵢ!)", space: "O(n)" },
    defaultInput: {
        jobs: [
            [
                [0, 3],
                [1, 2],
                [2, 2],
            ],
            [
                [0, 2],
                [2, 1],
                [1, 4],
            ],
            [
                [1, 4],
                [2, 3],
                [0, 2],
            ],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize machine and job ready times to zero",
        "branch on a ready job: schedule at max(machine, job), update times, prune if bound",
        "when every operation is scheduled, record the makespan",
        "backtrack and try the next job choice",
        "done: return the schedule with the smallest makespan",
    ],
};

export default module;
