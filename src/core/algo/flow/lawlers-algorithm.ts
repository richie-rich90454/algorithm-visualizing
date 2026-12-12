/**
 * lawlers-algorithm.ts – Lawler's algorithm for 1|prec|Lmax.
 *
 * When all jobs share one machine and precedence constraints only say what
 * must come before what, schedule backwards: at each step every job with no
 * unscheduled successor is eligible, and the eligible job with the largest due
 * date is placed last in the remaining time slot. This yields an order that
 * minimizes the maximum lateness.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Job = { id: string; processing: number; due: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { jobs?: Job[]; precedence?: Array<[string, string]> } | null) ?? {};
    const jobs: Job[] =
        task.jobs ?? [
            { id: "A", processing: 3, due: 6 },
            { id: "B", processing: 2, due: 8 },
            { id: "C", processing: 2, due: 5 },
            { id: "D", processing: 4, due: 10 },
            { id: "E", processing: 1, due: 4 },
        ];
    const precedence = task.precedence ?? [
        ["A", "C"],
        ["B", "D"],
    ];
    const ids = jobs.map((job) => job.id);
    const byId = new Map(jobs.map((job) => [job.id, job]));
    const successors = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [before, after] of precedence) {
        successors.get(before)?.push(after);
    }

    const remaining = new Set(ids);
    const completion = new Map<string, number>();
    const latenessOf = new Map<string, number>();
    const order: string[] = [];
    let total = jobs.reduce((sum, job) => sum + job.processing, 0);
    let currentTime = total;
    let maxLateness = -Number.MAX_SAFE_INTEGER;
    let step = 0;

    const edges: VisualFrame["edges"] = precedence.map(([before, after], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${before}`,
        targetId: `node-${after}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    const nodes = (overrides: Map<string, EntityState> = new Map()): VisualEntity[] =>
        jobs.map((job) => {
            const done = completion.has(job.id);
            return {
                id: `node-${job.id}`,
                type: "node" as const,
                label: done ? `${job.id}@${completion.get(job.id)}` : job.id,
                value: job.id,
                state: overrides.get(job.id) ?? (done ? "sorted" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    processing: job.processing,
                    due: job.due,
                    scheduled: done,
                    lateness: latenessOf.get(job.id) ?? 0,
                },
            };
        });

    const snap = (
        line: number,
        description: string,
        overrides: Map<string, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(overrides),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            currentTime,
            scheduled: completion.size,
            maxLateness: completion.size === 0 ? 0 : maxLateness,
            order: order.join("→"),
        },
    });

    yield snap(0, `Read ${jobs.length} jobs and ${precedence.length} precedence edge(s).`);
    yield snap(1, `Total processing time is ${total}; schedule backwards from t = ${total}.`);

    let guard = 0;
    while (remaining.size > 0 && guard < ids.length + 1) {
        guard += 1;
        yield snap(2, `${remaining.size} job(s) remain; t = ${currentTime}.`);

        const eligible = ids.filter(
            (id) =>
                remaining.has(id) &&
                (successors.get(id) ?? []).every((next) => !remaining.has(next)),
        );
        yield snap(
            3,
            `Eligible (no unscheduled successor): [${eligible.join(", ")}].`,
            new Map(eligible.map((id) => [id, "highlight" as EntityState])),
        );

        let chosen = eligible[0] ?? "";
        for (const id of eligible) {
            if ((byId.get(id)?.due ?? 0) > (byId.get(chosen)?.due ?? 0)) {
                chosen = id;
            }
        }
        if (chosen === "") {
            break;
        }
        const chosenJob = byId.get(chosen) as Job;
        yield snap(
            4,
            `Largest due date among eligible is ${chosen} (due ${chosenJob.due}).`,
            new Map([[chosen, "comparing" as EntityState]]),
        );

        currentTime -= chosenJob.processing;
        const finish = currentTime + chosenJob.processing;
        const lateness = finish - chosenJob.due;
        completion.set(chosen, finish);
        latenessOf.set(chosen, lateness);
        maxLateness = Math.max(maxLateness, lateness);
        order.unshift(chosen);
        remaining.delete(chosen);
        yield snap(
            5,
            `Placed ${chosen} in [${currentTime}, ${finish}]; lateness ${lateness}.`,
            new Map([[chosen, "sorted" as EntityState]]),
        );
    }

    yield snap(
        6,
        `Done: order ${order.join("→")} with maximum lateness ${maxLateness}.`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "On a single machine, the last job finishes at the total processing time no matter what. Decide the last job first: it should be a job with no unscheduled successor, and among those the one with the largest due date, because it can absorb the most delay. Remove it, shrink the time horizon, and repeat.",
        invariants: [
            "Every unscheduled job still has all its successors unscheduled or scheduled later.",
            "The chosen job is scheduled at the end of the remaining time horizon.",
            "The remaining horizon equals the total processing time of unscheduled jobs.",
        ],
        correctness:
            "Suppose an optimal schedule ends with a job j that is not the eligible job with the largest due date, and let k be that job. Swapping j and k keeps precedence valid because both have no unscheduled successors at this point. The completion time of the last position is unchanged, and the maximum lateness cannot increase because k has the larger due date. Induction on the remaining jobs gives Lawler's optimal order.",
        complexityRationale:
            "Each of the n rounds scans the remaining jobs and their successor lists, costing O(n + m) per round and O(n·(n + m)) overall; a priority queue over eligible jobs improves this. The job, successor, and order tables use O(n + m) space.",
        uses: [
            "Single-machine scheduling with precedence and due dates",
            "Project milestone sequencing with deadlines",
            "A building block for more general lateness objectives",
        ],
        references: [
            "Lawler, Optimal sequencing of a single machine subject to precedence constraints, 1973",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems",
        ],
        workedExample:
            "Jobs A(3,6), B(2,8), C(2,5), D(4,10), E(1,4) with A before C and B before D. Backwards, D is eligible with the largest due date, then C, then A, then B, then E, giving E→B→A→C→D with completion times 1, 3, 6, 8, 12 and maximum lateness 3.",
    },
    id: "lawlers-algorithm",
    name: "Lawler's Algorithm",
    category: "flow",
    complexity: { time: "O(n·(n + m))", space: "O(n + m)" },
    defaultInput: {
        jobs: [
            { id: "A", processing: 3, due: 6 },
            { id: "B", processing: 2, due: 8 },
            { id: "C", processing: 2, due: 5 },
            { id: "D", processing: 4, due: 10 },
            { id: "E", processing: 1, due: 4 },
        ],
        precedence: [
            ["A", "C"],
            ["B", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read jobs with processing times, due dates, and precedence",
        "set the time horizon to the total processing time",
        "while unscheduled jobs remain",
        "find jobs with no unscheduled successor",
        "pick the eligible job with the largest due date",
        "place it last before the horizon and shrink the horizon",
        "done: the order minimizes maximum lateness",
    ],
};

export default module;
