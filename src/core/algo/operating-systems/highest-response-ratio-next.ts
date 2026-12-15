/**
 * highest-response-ratio-next.ts - Highest Response Ratio Next Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HRRN is a non-preemptive scheduler that balances shortest-job-first against
 * fairness. When the CPU frees up it scores every ready job by
 *
 *   ratio = (waiting time + burst time) / burst time = 1 + waiting / burst
 *
 * and runs the largest ratio to completion. A short job scores well
 * immediately, while a long job's score climbs as it waits, so it cannot be
 * starved forever. Ties go to the earlier arrival and then to the input order.
 * Waiting time is measured from arrival, so a job that arrives later never
 * collects credit for time before it existed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n jobs – one scan of the ready set per scheduling decision
 *   Space: O(n + H) for the job table and the H-slot timeline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per job, labeled id and arrival/burst.
 *   - Row 1 holds the response ratio of each ready job at the current decision.
 *   - Row 2 is the timeline, one cell per time unit, filled as jobs run.
 *   - The job that is running or being scored is YELLOW (comparing).
 *   - Finished jobs and their timeline slots are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Job {
    id: string;
    arrival: number;
    burst: number;
}

interface Task {
    jobs?: Job[];
}

const DEFAULT_JOBS: Job[] = [
    { id: "A", arrival: 0, burst: 6 },
    { id: "B", arrival: 1, burst: 3 },
    { id: "C", arrival: 2, burst: 1 },
    { id: "D", arrival: 12, burst: 5 },
];

function normalize(input: unknown): Job[] {
    const task = (input as Task | null) ?? {};
    const raw = Array.isArray(task.jobs) && task.jobs.length > 0 ? task.jobs : DEFAULT_JOBS;
    const jobs = raw
        .filter((job) => job && typeof job.id === "string" && job.id.length > 0)
        .map((job) => ({
            id: job.id,
            arrival: Math.max(0, Math.floor(Number(job.arrival) || 0)),
            burst: Math.max(1, Math.floor(Number(job.burst) || 1)),
        }))
        .slice(0, 8);
    return jobs.length > 0 ? jobs : DEFAULT_JOBS.map((job) => ({ ...job }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const jobs = normalize(input);
    const n = jobs.length;
    const horizon = Math.max(...jobs.map((job) => job.arrival)) + jobs.reduce((sum, job) => sum + job.burst, 0);
    const timeline = new Array<number>(horizon).fill(-1);
    const completion = new Array<number>(n).fill(-1);
    const ratios = new Array<number>(n).fill(0);
    const order: number[] = [];
    let clock = Math.min(...jobs.map((job) => job.arrival));
    let running = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        jobs.forEach((job, index) => {
            let state: EntityState = "idle";
            if (index === running) state = "comparing";
            else if (completion[index] >= 0) state = "sorted";
            else if (job.arrival <= clock) state = "visited";
            entities.push({
                id: `job-${index}`,
                type: "cell" as const,
                label: `${job.id} ${job.arrival}/${job.burst}`,
                value: job.burst,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, jobId: job.id, arrival: job.arrival, burst: job.burst },
            });
            entities.push({
                id: `ratio-${index}`,
                type: "cell" as const,
                label: job.arrival <= clock && completion[index] < 0 ? ratios[index]!.toFixed(2) : "-",
                value: ratios[index] ?? 0,
                state: index === running ? "comparing" : completion[index] >= 0 ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, jobId: job.id },
            });
        });
        for (let time = 0; time < horizon; time += 1) {
            const owner = timeline[time] as number;
            entities.push({
                id: `time-${time}`,
                type: "cell" as const,
                label: owner >= 0 ? (jobs[owner]?.id ?? "?") : ".",
                value: owner,
                state: owner < 0 ? "idle" : owner === running ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: time, owner },
            });
        }
        const turnaround = jobs.map((job, index) => (completion[index] >= 0 ? completion[index] - job.arrival : -1));
        const waiting = jobs.map((job, index) => (completion[index] >= 0 ? completion[index] - job.arrival - job.burst : -1));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 3,
                cols: Math.max(n, horizon),
                clock,
                running,
                ready: jobs.map((job, index) => (job.arrival <= clock && completion[index] < 0 ? index : -1)).filter((i) => i >= 0),
                ratios: ratios.map((value) => Number(value.toFixed(6))),
                order: [...order],
                timeline: [...timeline],
                completion: [...completion],
                turnaround,
                waiting,
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} job(s); the clock starts at ${clock}.`, 0, { jobs: jobs.map((job) => `${job.id}:${job.arrival}/${job.burst}`) });
    yield frame(`Clock ${clock}; the ready set is empty until jobs arrive.`, 1);

    while (order.length < n) {
        yield frame(`Clock ${clock}: ${n - order.length} job(s) unfinished.`, 2);

        const ready = jobs
            .map((job, index) => ({ job, index }))
            .filter(({ job, index }) => job.arrival <= clock && completion[index] < 0)
            .map(({ index }) => index);
        yield frame(`Admit arrivals: ready = [${ready.map((index) => jobs[index]?.id).join(", ")}].`, 3);

        if (ready.length === 0) {
            const nextArrival = Math.min(
                ...jobs.filter((_job, index) => completion[index] < 0).map((job) => job.arrival),
            );
            yield frame(`Nothing is ready; jump the clock from ${clock} to ${nextArrival}.`, 4, {
                from: clock,
                to: nextArrival,
            });
            clock = nextArrival;
            continue;
        }

        for (const index of ready) {
            const job = jobs[index] as Job;
            const waited = clock - job.arrival;
            ratios[index] = (waited + job.burst) / job.burst;
            yield frame(
                `${job.id}: (wait ${waited} + burst ${job.burst}) / ${job.burst} = ${ratios[index]!.toFixed(3)}.`,
                5,
                { index, waited },
            );
        }

        let chosen = ready[0] as number;
        for (const index of ready) {
            const better =
                (ratios[index] as number) > (ratios[chosen] as number) ||
                ((ratios[index] as number) === (ratios[chosen] as number) &&
                    ((jobs[index] as Job).arrival < (jobs[chosen] as Job).arrival ||
                        ((jobs[index] as Job).arrival === (jobs[chosen] as Job).arrival && index < chosen)));
            if (better) chosen = index;
        }
        running = chosen;
        yield frame(
            `Pick ${(jobs[chosen] as Job).id} with the largest ratio ${(ratios[chosen] as number).toFixed(3)}.`,
            6,
            { chosen },
        );

        const start = clock;
        const end = start + (jobs[chosen] as Job).burst;
        for (let time = start; time < end; time += 1) timeline[time] = chosen;
        clock = end;
        completion[chosen] = end;
        order.push(chosen);
        yield frame(`Run ${(jobs[chosen] as Job).id} from ${start} to ${end}.`, 7, { start, end });

        const job = jobs[chosen] as Job;
        yield frame(
            `${job.id} completes at ${end}: turnaround ${end - job.arrival}, waiting ${end - job.arrival - job.burst}.`,
            8,
            {
                completion: end,
                turnaround: end - job.arrival,
                waiting: end - job.arrival - job.burst,
            },
        );
        running = -1;
    }

    const turnaround = jobs.map((job, index) => (completion[index] as number) - job.arrival);
    const averageTurnaround = turnaround.reduce((sum, value) => sum + value, 0) / n;
    yield frame(`Done: order [${order.map((index) => jobs[index]?.id).join(", ")}], average turnaround ${averageTurnaround.toFixed(3)}.`, 9, {
        averageTurnaround: Number(averageTurnaround.toFixed(6)),
        averageWaiting: Number((turnaround.reduce((sum, value, index) => sum + value - (jobs[index] as Job).burst, 0) / n).toFixed(6)),
    });
}

const module: AlgorithmModule = {
    id: "highest-response-ratio-next",
    name: "Highest Response Ratio Next (HRRN)",
    category: "operating-systems",
    complexity: { time: "O(n^2)", space: "O(n + H)" },
    defaultInput: { jobs: DEFAULT_JOBS },
    visualType: "grid",
    run,
    pseudocode: [
        "read the jobs with arrival and burst times",
        "set the clock to the first arrival and clear the ready set",
        "while some job is unfinished",
        "admit every job that has arrived",
        "if the ready set is empty, advance the clock to the next arrival",
        "for each ready job compute (wait + burst) / burst",
        "pick the largest ratio, breaking ties by arrival then index",
        "run it to completion and advance the clock by its burst",
        "record completion, turnaround, and waiting times",
        "return the schedule and the average turnaround",
    ],
    education: {
        intuition:
            "Shortest-job-first is efficient but cruel: a long job can wait forever while short ones keep arriving. HRRN adds age to the score. The numerator grows with waiting time, so a neglected job eventually outranks newcomers, while a short job still wins early because its burst divides the same numerator. The result behaves like SJF under light load and like first-come-first-served under heavy load.",
        invariants: [
            "A job's ratio is at least 1 and grows by 1/burst for every unit it waits.",
            "The clock never runs a job before it arrives.",
            "Once chosen, a job runs to completion: the schedule is non-preemptive.",
            "Every job appears exactly once in the schedule.",
        ],
        correctness:
            "At each decision the scheduler evaluates all ready jobs and selects a maximum ratio, with a total tie-break rule, so exactly one job is chosen and it is the maximum. The clock advances to the end of that job, and the job is removed from the ready set, so the loop makes progress and terminates after n decisions. Because the ratio increases without bound as waiting grows, a job that is always ready eventually has the largest ratio, which rules out starvation.",
        complexityRationale:
            "There are n scheduling decisions, and each scans the n jobs to build the ready set and again to pick the maximum, so the time is quadratic in the number of jobs. The timeline needs as many slots as the total elapsed time H, and the job tables need n entries.",
        uses: [
            "Teaching the trade-off between efficiency and fairness in schedulers",
            "Batch systems where job runtimes are known in advance",
            "Comparing non-preemptive policies on the same workload",
        ],
        references: [
            "Brinch Hansen, P., Operating System Principles, Prentice Hall, 1973",
            "Silberschatz, A., Galvin, P., and Gagne, G., Operating System Concepts, chapter on CPU scheduling",
        ],
        workedExample:
            "With jobs A(0, 6), B(1, 3), C(2, 1), D(12, 5) the clock starts at 0 and A is the only arrival, so A runs to 6. At 6 the ratios are B: 8/3 = 2.67 and C: 5/1 = 5, so C runs next. At 7, B scores 9/3 = 3 and runs to 10. Nothing else has arrived, so the clock jumps to 12 and D runs to 17. The order is A, C, B, D.",
    },
};

export default module;
