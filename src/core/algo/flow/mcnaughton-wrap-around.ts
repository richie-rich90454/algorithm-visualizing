/**
 * mcnaughton-wrap-around.ts – McNaughton's Preemptive Scheduling Rule
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Several identical machines must finish a set of jobs, and a job may be
 * preempted and resumed on another machine. Two facts bound the best possible
 * makespan T: no schedule beats the largest single job, and none beats the
 * average load. McNaughton's rule reaches the larger of those two bounds by
 * laying the jobs end to end across m rows of width T. When a job reaches the
 * end of a row it is preempted, and its remainder starts the next row.
 *
 * Because the total work fits in m rows of width T, the last row may end with
 * idle time: that slack is exactly what lets every split job finish.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) to place n jobs on m machines
 *   Space: O(n + m) for the schedule segments
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is machines (rows) by time slots (columns) of width T.
 *   - Cells of the job being placed are YELLOW (comparing).
 *   - Finished jobs are GREEN (sorted); idle slots are gray (unvisited).
 *   - The machine currently being filled is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At most m−1 preemptions, one per row boundary.
 *   - The makespan equals the lower bound, so it is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface McNaughtonInput {
    machines?: number;
    jobs?: number[];
}

const DEFAULT_MACHINES = 3;
const DEFAULT_JOBS = [4, 3, 3, 2, 2, 2];

interface Segment {
    machine: number;
    job: number;
    start: number;
    length: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as McNaughtonInput | null) ?? {};
    const machineCount = Math.max(1, Math.min(5, Math.floor(task.machines ?? DEFAULT_MACHINES)));
    const jobs = (task.jobs ?? DEFAULT_JOBS).map((value) => Math.max(1, Math.floor(value))).slice(0, 10);

    const totalWork = jobs.reduce((sum, value) => sum + value, 0);
    const largest = jobs.length > 0 ? Math.max(...jobs) : 0;
    const makespan = Math.max(largest, Math.ceil(totalWork / machineCount));

    // Precompute the placement so frames can replay it.
    const segments: Segment[] = [];
    let machine = 0;
    let cursor = 0;
    let preemptions = 0;
    for (let job = 0; job < jobs.length; job += 1) {
        let remaining = jobs[job] ?? 0;
        while (remaining > 0 && machine < machineCount) {
            const space = makespan - cursor;
            const take = Math.min(space, remaining);
            segments.push({ machine, job, start: cursor, length: take });
            cursor += take;
            remaining -= take;
            if (cursor === makespan) {
                machine += 1;
                cursor = 0;
                if (remaining > 0) preemptions += 1;
            }
        }
    }

    const jobName = (job: number): string => String.fromCharCode(65 + (job % 26));

    const cells = (upto: number, active: number, activeMachine: number): VisualEntity[] => {
        const filled = new Map<string, number>();
        for (const segment of segments.slice(0, upto)) {
            for (let t = segment.start; t < segment.start + segment.length; t += 1) {
                filled.set(`${segment.machine}-${t}`, segment.job);
            }
        }
        const out: VisualEntity[] = [];
        for (let row = 0; row < machineCount; row += 1) {
            for (let col = 0; col < makespan; col += 1) {
                const job = filled.get(`${row}-${col}`);
                let state: EntityState = "unvisited";
                let label = "·";
                if (job !== undefined) {
                    label = jobName(job);
                    state = job === active ? "comparing" : "sorted";
                } else if (row === activeMachine) {
                    state = "highlight";
                }
                out.push({
                    id: `slot-${row}-${col}`,
                    type: "cell",
                    label,
                    value: job ?? -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, job: job ?? -1 },
                });
            }
        }
        return out;
    };

    const loads = (upto: number = segments.length): number[] => {
        const load = new Array<number>(machineCount).fill(0);
        for (const segment of segments.slice(0, upto)) {
            load[segment.machine] = (load[segment.machine] ?? 0) + segment.length;
        }
        return load;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        upto: number,
        active: number,
        meta: Record<string, MetaValue> = {},
        activeMachine = -1,
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(upto, active, activeMachine),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            machines: machineCount,
            jobs: jobs.length,
            makespan,
            totalWork,
            lowerBound: makespan,
            preemptions,
            loads: loads(upto),
            ...meta,
        },
    });

    yield snap(
        `Setup: ${jobs.length} jobs totaling ${totalWork} on ${machineCount} machines. T = max(${largest}, ⌈${totalWork}/${machineCount}⌉) = ${makespan}.`,
        0,
        0,
        -1,
        { segments: [] },
    );
    step += 1;

    yield snap(
        `Lay the jobs end to end across ${machineCount} rows of width ${makespan}; row boundaries are where preemption happens.`,
        1,
        0,
        -1,
        { segments: [] },
    );
    step += 1;

    for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index] as Segment;
        const before = segments.slice(0, index).reduce(
            (sum, other) => sum + (other.job === segment.job ? other.length : 0),
            0,
        );
        const split = before > 0;
        const line = split ? 3 : 2;
        yield snap(
            split
                ? `Continue job ${jobName(segment.job)} on machine ${segment.machine + 1} at time ${segment.start} for ${segment.length} unit(s).`
                : `Place job ${jobName(segment.job)} on machine ${segment.machine + 1} at time ${segment.start} for ${segment.length} unit(s).`,
            line,
            index + 1,
            segment.job,
            {
                job: jobName(segment.job),
                machine: segment.machine + 1,
                start: segment.start,
                length: segment.length,
                segments: segments.slice(0, index + 1).map((s) => ({ ...s })),
            },
            segment.machine,
        );
        step += 1;
    }

    yield snap(
        `All jobs are placed. Machine loads are ${loads().join(", ")} against a cap of ${makespan}.`,
        4,
        segments.length,
        -1,
        { segments: segments.map((segment) => ({ ...segment })) },
    );
    step += 1;

    yield snap(
        `Done: every job is complete and no machine exceeds T = ${makespan}. Since T meets both lower bounds, the schedule is optimal.`,
        5,
        segments.length,
        -1,
        { segments: segments.map((segment) => ({ ...segment })), optimal: true },
    );
}

const module: AlgorithmModule = {
    id: "mcnaughton-wrap-around",
    name: "McNaughton's Rule",
    category: "flow",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: { machines: DEFAULT_MACHINES, jobs: DEFAULT_JOBS },
    visualType: "grid",
    run,
    pseudocode: [
        "T ← max(largest job, ⌈total work / m⌉)",
        "lay the jobs end to end across m rows of width T",
        "fill the current row; a job reaching the row boundary is preempted",
        "continue the remainder at the start of the next row",
        "after the last row every job is placed; idle slots may remain",
        "done: no row exceeds T, so makespan T is optimal",
    ],
    education: {
        intuition:
            "Two limits are unavoidable: a job cannot run faster than on one machine, and the work must be spread over all machines. Preemption turns those limits into a matching upper bound, because jobs can be packed like a continuous ribbon into m rows of the same length. Whenever a job hits the end of a row it simply continues at the start of the next one.",
        invariants: [
            "Every row holds at most T units of work.",
            "Each job's placed pieces sum exactly to its processing time.",
            "Only the job at a row boundary is ever split.",
        ],
        correctness:
            "The construction places all work because m·T is at least the total work, and it never needs a row beyond the last one. A split job appears once at the end of one row and once at the start of the next, so no machine runs two pieces of the same job at the same time and every job receives its full processing time. Both lower bounds are met by T, so no schedule can finish sooner and this one is optimal.",
        complexityRationale:
            "Each job piece is appended once while scanning the jobs, and advancing rows happens at most m times, so the placement is O(n + m). Segments store at most n + m−1 entries, giving the same space bound.",
        uses: [
            "Load balancing with splittable work on identical servers",
            "Teaching preemption and lower-bound arguments in scheduling",
            "A subroutine in longer preemptive scheduling algorithms",
        ],
        references: [
            "R. McNaughton, Scheduling with Deadlines and Loss Functions, Management Science 1959",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems, chapters on preemptive scheduling",
        ],
        workedExample:
            "With m = 3 machines and jobs 4, 3, 3, 2, 2, 2 the total is 16, so T = max(4, 6) = 6. Row 1 holds the 4-unit job A and 2 units of job B; the last unit of B starts row 2, which also holds job C (3 units) and job D (2 units). Row 3 holds jobs E and F (2 units each) plus two idle slots. No row exceeds 6 and every job is complete.",
    },
};

export default module;
