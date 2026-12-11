/**
 * preemptive-deadline-scheduling.ts – Preemptive Scheduling with Release Times
 * and Deadlines (Max-Flow Feasibility)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One machine must run a set of jobs. Job j is available from its release
 * time r[j] to its deadline d[j] and needs p[j] units of processing; it may be
 * preempted freely. Can every deadline be met?
 *
 * Horn's max-flow model answers exactly that:
 *
 *   1. Cut the timeline at every release and deadline into elementary
 *      intervals, each with a length.
 *   2. Source → job j has capacity p[j].
 *   3. Job j → interval I has capacity length(I) when I lies inside
 *      [r[j], d[j]].
 *   4. Interval I → sink has capacity length(I).
 *
 * A flow of value sum(p) assigns every processing unit to a legal interval, so
 * the deadlines are met. If the maximum flow is smaller, no schedule exists –
 * which agrees with the earliest-deadline-first rule.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · E²) with BFS augmenting paths
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each job is a row cell with its [release, deadline] and processing time.
 *   - Each elementary interval is a column with its length.
 *   - An allocation cell records how much of a job runs in that interval.
 *   - The augmenting path is COMPARING; the final schedule is SORTED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A job only receives time inside its own window.
 *   - No interval allocates more time than its length.
 *   - Feasibility matches the earliest-deadline-first simulation exactly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * The preemptive scheduling generator.
 *
 * @param input `{ jobs }` – each job is [release, deadline, processing].
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: Array<[number, number, number]> } | null) ?? {};
    const jobs: Array<[number, number, number]> = task.jobs ?? [
        [0, 4, 2],
        [1, 5, 2],
        [3, 6, 1],
        [0, 6, 1],
    ];
    const jobCount = jobs.length;
    const totalWork = jobs.reduce((sum, [, , p]) => sum + Math.max(0, p), 0);

    const times = [
        ...new Set(jobs.flatMap(([release, deadline]) => [release, deadline])),
    ].sort((a, b) => a - b);
    const intervals = times.slice(0, -1).map((start, index) => ({
        start,
        end: times[index + 1] ?? start,
    }));

    const allocation: number[][] = jobs.map(() => intervals.map(() => 0));

    // Residual network.
    const residual = new Map<string, Map<string, number>>();
    const setCap = (u: string, v: string, cap: number): void => {
        const row = residual.get(u) ?? new Map<string, number>();
        row.set(v, cap);
        residual.set(u, row);
    };
    const getCap = (u: string, v: string): number => residual.get(u)?.get(v) ?? 0;
    const bump = (u: string, v: string, amount: number): void => setCap(u, v, getCap(u, v) + amount);

    for (let j = 0; j < jobCount; j += 1) {
        setCap("S", `j${j}`, Math.max(0, jobs[j]?.[2] ?? 0));
        setCap(`j${j}`, "S", 0);
        intervals.forEach((interval, index) => {
            const [release, deadline] = jobs[j] ?? [0, 0, 0];
            if (interval.start >= release && interval.end <= deadline) {
                setCap(`j${j}`, `I${index}`, interval.end - interval.start);
                setCap(`I${index}`, `j${j}`, 0);
            }
        });
    }
    intervals.forEach((interval, index) => {
        setCap(`I${index}`, "T", interval.end - interval.start);
        setCap("T", `I${index}`, 0);
    });

    let step = 0;
    let flow = 0;
    const gantt = new Map<number, string>();

    interface Highlight {
        job?: number;
        interval?: number;
        edge?: [number, number];
        path?: Array<[number, number]>;
        infeasible?: boolean;
    }

    const buildEntities = (highlight: Highlight): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        intervals.forEach((interval, index) => {
            entities.push({
                id: `int-${index}`,
                type: "cell",
                label: `${interval.start}-${interval.end}`,
                value: interval.end - interval.start,
                state: highlight.interval === index ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index + 1, kind: "interval" },
            });
        });
        jobs.forEach((job, j) => {
            const [release, deadline, processing] = job;
            entities.push({
                id: `job-${j}`,
                type: "cell",
                label: `J${j} [${release},${deadline}] p=${processing}`,
                value: processing,
                state: highlight.job === j ? "active" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: j + 1, col: 0, kind: "job" },
            });
            intervals.forEach((_, index) => {
                const amount = allocation[j]?.[index] ?? 0;
                const inPath = highlight.path?.some(([jj, ii]) => jj === j && ii === index) ?? false;
                const onEdge = highlight.edge?.[0] === j && highlight.edge[1] === index;
                let state: EntityState = amount > 0 ? "sorted" : "idle";
                if (inPath) state = "comparing";
                if (onEdge) state = "active";
                entities.push({
                    id: `alloc-${j}-${index}`,
                    type: "cell",
                    label: amount > 0 ? String(amount) : "·",
                    value: amount,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: j + 1, col: index + 1, kind: "allocation" },
                });
            });
        });
        intervals.forEach((interval, index) => {
            const used = allocation.reduce((sum, row) => sum + (row[index] ?? 0), 0);
            entities.push({
                id: `icap-${index}`,
                type: "cell",
                label: `${used}/${interval.end - interval.start}`,
                value: interval.end - interval.start,
                state: used === interval.end - interval.start ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: jobCount + 1, col: index + 1, kind: "intervalCapacity" },
            });
        });
        for (let t = times[0] ?? 0; t < (times[times.length - 1] ?? 0); t += 1) {
            entities.push({
                id: `gantt-${t}`,
                type: "cell",
                label: gantt.get(t) ?? "·",
                value: gantt.get(t) ?? "",
                state: gantt.has(t) ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: jobCount + 2, col: t - (times[0] ?? 0) + 1, kind: "gantt" },
            });
        }
        entities.push({
            id: "flow-cell",
            type: "cell",
            label: `flow ${flow}/${totalWork}`,
            value: flow,
            state: highlight.infeasible ? "error" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: jobCount + 3, col: 0, kind: "flow" },
        });
        return entities;
    };

    const frame = (description: string, line: number, highlight: Highlight): VisualFrame => {
        const current = step;
        step += 1;
        const feasible = flow === totalWork && totalWork >= 0;
        return {
            stepNumber: current,
            entities: buildEntities(highlight),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                feasible,
                flow,
                totalWork,
                schedule: [...gantt.entries()]
                    .sort((a, b) => a[0] - b[0])
                    .map(([t, who]) => `${t}:${who}`)
                    .join(" "),
            },
        };
    };

    yield frame(
        `${jobCount} jobs on one preemptive machine, ${totalWork} units of work in total.`,
        0,
        {},
    );
    yield frame(
        `Timeline cut at ${times.join(", ")} into ${intervals.length} elementary interval(s).`,
        1,
        {},
    );

    for (let j = 0; j < jobCount; j += 1) {
        yield frame(
            `Source → J${j} with capacity ${jobs[j]?.[2]} (its processing time).`,
            2,
            { job: j },
        );
    }
    yield frame(
        "Each job connects to every interval inside its [release, deadline] window.",
        3,
        {},
    );
    yield frame("Each interval connects to the sink with its length as capacity.", 4, {});

    for (;;) {
        const parent = new Map<string, string>();
        const queue: string[] = ["S"];
        const seen = new Set<string>(["S"]);
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const [v, cap] of residual.get(u) ?? []) {
                if (cap > 0 && !seen.has(v)) {
                    seen.add(v);
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!seen.has("T")) {
            break;
        }

        const pathNodes: string[] = [];
        let cursor = "T";
        while (cursor !== "S") {
            pathNodes.push(cursor);
            cursor = parent.get(cursor) ?? "S";
        }
        pathNodes.push("S");
        pathNodes.reverse();

        let bottleneck = Infinity;
        for (let index = 0; index < pathNodes.length - 1; index += 1) {
            bottleneck = Math.min(
                bottleneck,
                getCap(pathNodes[index] ?? "", pathNodes[index + 1] ?? ""),
            );
        }
        if (!Number.isFinite(bottleneck) || bottleneck <= 0) {
            break;
        }

        const pairs: Array<[number, number]> = [];
        for (let index = 0; index < pathNodes.length - 1; index += 1) {
            const u = pathNodes[index] ?? "";
            const v = pathNodes[index + 1] ?? "";
            const jobU = /^j(\d+)$/.exec(u);
            const intV = /^I(\d+)$/.exec(v);
            const intU = /^I(\d+)$/.exec(u);
            const jobV = /^j(\d+)$/.exec(v);
            if (jobU && intV) pairs.push([Number(jobU[1]), Number(intV[1])]);
            else if (intU && jobV) pairs.push([Number(jobV[1]), Number(intU[1])]);
        }

        yield frame(
            `BFS path ${pathNodes.join(" → ")} with bottleneck ${bottleneck}.`,
            5,
            { path: pairs },
        );

        for (let index = 0; index < pathNodes.length - 1; index += 1) {
            const u = pathNodes[index] ?? "";
            const v = pathNodes[index + 1] ?? "";
            bump(u, v, -bottleneck);
            bump(v, u, bottleneck);
            const jobU = /^j(\d+)$/.exec(u);
            const intV = /^I(\d+)$/.exec(v);
            if (jobU && intV) {
                const j = Number(jobU[1]);
                const i = Number(intV[1]);
                allocation[j][i] = (allocation[j]?.[i] ?? 0) + bottleneck;
                yield frame(
                    `Pushed ${bottleneck} unit(s) from J${j} into interval ${i}.`,
                    5,
                    { edge: [j, i], path: pairs },
                );
            } else {
                const intU = /^I(\d+)$/.exec(u);
                const jobV = /^j(\d+)$/.exec(v);
                if (intU && jobV) {
                    const j = Number(jobV[1]);
                    const i = Number(intU[1]);
                    allocation[j][i] = Math.max(0, (allocation[j]?.[i] ?? 0) - bottleneck);
                    yield frame(
                        `Canceled ${bottleneck} unit(s) of J${j} from interval ${i}.`,
                        5,
                        { edge: [j, i], path: pairs },
                    );
                }
            }
        }
        flow += bottleneck;

        // Rebuild the Gantt chart from the current allocation.
        gantt.clear();
        intervals.forEach((interval, index) => {
            const pieces: number[] = [];
            for (let j = 0; j < jobCount; j += 1) {
                for (let unit = 0; unit < (allocation[j]?.[index] ?? 0); unit += 1) {
                    pieces.push(j);
                }
            }
            pieces.sort((a, b) => {
                const da = jobs[a]?.[1] ?? 0;
                const db = jobs[b]?.[1] ?? 0;
                return da - db || a - b;
            });
            pieces.forEach((j, offset) => {
                gantt.set(interval.start + offset, `J${j}`);
            });
        });
    }

    const feasible = flow === totalWork;
    yield frame(
        feasible
            ? `Max flow ${flow} equals the total work – a preemptive schedule exists.`
            : `Max flow ${flow} is below ${totalWork} – some job must miss its deadline.`,
        6,
        { infeasible: !feasible },
    );
    yield frame(
        feasible
            ? `Gantt chart: ${[...gantt.entries()]
                  .sort((a, b) => a[0] - b[0])
                  .map(([t, who]) => `${t}:${who}`)
                  .join(" ")}.`
            : "No Gantt chart: the deadline constraints cannot all be satisfied.",
        7,
        { infeasible: !feasible },
    );
    yield frame(
        feasible ? "Done: all jobs scheduled inside their windows." : "Done: infeasible instance.",
        8,
        { infeasible: !feasible },
    );
}

/** The preemptive scheduling module, registered with the engine. */
const module: AlgorithmModule = {
    id: "preemptive-deadline-scheduling",
    name: "Preemptive Deadline Scheduling (Flow)",
    category: "flow",
    complexity: { time: "O(V · E²)", space: "O(V + E)" },
    defaultInput: {
        jobs: [
            [0, 4, 2],
            [1, 5, 2],
            [3, 6, 1],
            [0, 6, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "collect all release and deadline times and sort them into interval boundaries",
        "create a source, a node per job, a node per elementary interval, and a sink",
        "add source → job j with capacity p[j]",
        "add job j → interval I with capacity length(I) when I lies inside [r[j], d[j]]",
        "add interval I → sink with capacity length(I)",
        "while BFS finds an augmenting path: push as much as possible",
        "if total flow equals the sum of processing times, the schedule is feasible",
        "read each job's time in each interval from the flow and draw the Gantt chart",
        "done: feasible schedule or a proof that the deadlines cannot all be met",
    ],
    education: {
        intuition:
            "A preemptive job can be chopped into unit slices and placed anywhere inside its window. Each slice is a unit of flow from the job to a time interval where the job is allowed to run. The intervals can accept at most their length, so a saturating flow is exactly a valid schedule. Earliest-deadline-first is the greedy counterpart of the same feasibility condition.",
        invariants: [
            "A job receives time only in intervals inside its [release, deadline] window.",
            "The time allocated in an interval never exceeds the interval length.",
            "The flow value equals the total processing time allocated so far.",
        ],
        correctness:
            "Any schedule yields a flow: send each job's processing in interval I along job → I and I → sink. Conversely a saturating flow can be unrolled into a schedule because each job's total is met and each interval is filled no more than its length. Hence feasibility is exactly the existence of a saturating flow. EDF decides the same question: if EDF misses a deadline, at the first miss the released unfinished jobs have more work than time before that deadline, which violates the cut capacity in the network.",
        complexityRationale:
            "With J jobs and at most 2J - 1 intervals the network has O(J) vertices and O(J²) edges. Each BFS augmentation costs O(E) and at most O(J) units are pushed in total, giving O(J³) in practice and O(V E²) as a safe bound; the allocation table uses O(J²) space.",
        uses: [
            "Real-time operating system admission control",
            "Unit commitment and production planning with windows",
            "Scheduling divisible loads on a single resource",
        ],
        references: [
            "W. A. Horn, \"Some Simple Scheduling Algorithms\", Naval Research Logistics Quarterly, 1974",
            "J. R. Jackson, \"Scheduling a Production Line to Minimize Maximum Tardiness\", 1955",
        ],
        workedExample:
            "Jobs [0,4,2], [1,5,2], [3,6,1], [0,6,1] give intervals 0-1, 1-3, 3-4, 4-5, 5-6. A saturating flow of 6 assigns J0 to 0-1 and 1-3, J1 to 3-4 and part of 1-3, and J2, J3 to the late intervals. EDF produces the same order: J0, J1, J1, J2, J3, J3 by increasing deadline.",
    },
};

export default module;
