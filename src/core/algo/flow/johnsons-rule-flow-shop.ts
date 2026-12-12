/**
 * johnsons-rule-flow-shop.ts – Johnson's Rule (Two-Machine Flow Shop)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every job must run on machine A and then on machine B. Johnson's rule
 * builds a makespan-minimizing order in one pass:
 *
 *   1. Split the jobs into U = { a ≤ b } and V = { a > b }.
 *   2. Sort U by increasing A time and V by decreasing B time.
 *   3. Run U followed by V.
 *
 * The intuition is that short A times should go first and short B times last,
 * so the second machine is never starved and never piles up work.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – two sorts dominate
 *   Space: O(n) for the two sets and the resulting sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the jobs with their A and B times.
 *   - Row 1 shows the sequence as it is assembled.
 *   - Rows 2 and 3 show the completion time of each position on A and B.
 *   - The job under consideration is YELLOW (comparing); settled work is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Job {
    id: string;
    a: number;
    b: number;
}

const DEFAULT_JOBS: Job[] = [
    { id: "J1", a: 3, b: 2 },
    { id: "J2", a: 2, b: 4 },
    { id: "J3", a: 5, b: 1 },
    { id: "J4", a: 1, b: 3 },
    { id: "J5", a: 4, b: 2 },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: Job[] } | null) ?? {};
    const jobs: Job[] = (task.jobs ?? DEFAULT_JOBS).map((job, index) => ({
        id: String(job.id ?? `J${index + 1}`),
        a: Math.max(0, Number(job.a) || 0),
        b: Math.max(0, Number(job.b) || 0),
    }));
    const n = jobs.length;

    const states = new Map<string, EntityState>();
    const sequence: Array<Job | null> = Array<Job | null>(n).fill(null);
    const machine1: number[] = Array<number>(n).fill(0);
    const machine2: number[] = Array<number>(n).fill(0);

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        jobs.forEach((job, index) => {
            out.push({
                id: `job-${index}`,
                type: "cell",
                label: `${job.id} A${job.a} B${job.b}`,
                value: job.id,
                state: states.get(`job-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, a: job.a, b: job.b },
            });
        });
        sequence.forEach((job, slot) => {
            out.push({
                id: `seq-${slot}`,
                type: "cell",
                label: job ? job.id : "–",
                value: job ? job.id : "",
                state: job ? (states.get(`seq-${slot}`) ?? "sorted") : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: slot },
            });
        });
        machine1.forEach((value, slot) => {
            out.push({
                id: `m1-${slot}`,
                type: "cell",
                label: value > 0 ? String(value) : "",
                value,
                state: value > 0 ? "visited" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: slot },
            });
        });
        machine2.forEach((value, slot) => {
            out.push({
                id: `m2-${slot}`,
                type: "cell",
                label: value > 0 ? String(value) : "",
                value,
                state: value > 0 ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 3, col: slot },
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
        yield snap("No jobs – nothing to schedule.", 0, { makespan: 0 });
        return;
    }

    yield snap(
        `Two-machine flow shop with ${n} jobs. Each job visits machine A, then machine B.`,
        0,
        { jobs: n },
    );

    const setU: Job[] = [];
    const setV: Job[] = [];
    for (const [index, job] of jobs.entries()) {
        states.set(`job-${index}`, "comparing");
        if (job.a <= job.b) {
            setU.push(job);
        } else {
            setV.push(job);
        }
        yield snap(
            `${job.id}: A=${job.a} ${job.a <= job.b ? "≤" : ">"} B=${job.b} – placed in set ${job.a <= job.b ? "U" : "V"}.`,
            1,
            { U: setU.length, V: setV.length },
        );
        states.set(`job-${index}`, "visited");
    }

    setU.sort((x, y) => x.a - y.a || x.id.localeCompare(y.id));
    yield snap(
        `Set U sorted by increasing A time: ${setU.map((j) => j.id).join(", ") || "empty"}.`,
        2,
        { U: setU.length },
    );

    setV.sort((x, y) => y.b - x.b || x.id.localeCompare(y.id));
    yield snap(
        `Set V sorted by decreasing B time: ${setV.map((j) => j.id).join(", ") || "empty"}.`,
        3,
        { V: setV.length },
    );

    const order = [...setU, ...setV];
    for (const [slot, job] of order.entries()) {
        sequence[slot] = job;
        states.set(`job-${jobs.indexOf(job)}`, "sorted");
        states.set(`seq-${slot}`, "active");
        yield snap(`Place ${job.id} in position ${slot + 1} of the sequence U followed by V.`, 4, {
            placed: slot + 1,
        });
        states.set(`seq-${slot}`, "sorted");
    }

    let aFree = 0;
    let bFree = 0;
    for (const [slot, job] of order.entries()) {
        aFree += job.a;
        bFree = Math.max(bFree, aFree) + job.b;
        machine1[slot] = aFree;
        machine2[slot] = bFree;
        yield snap(
            `${job.id}: machine A finishes at ${aFree}, machine B finishes at ${bFree}.`,
            5,
            { makespan: bFree },
        );
    }

    yield snap(
        `Done – Johnson's sequence ${order.map((j) => j.id).join(" → ")} has makespan ${bFree}.`,
        6,
        { makespan: bFree, order: order.map((j) => j.id).join("→") },
    );
}

const module: AlgorithmModule = {
    id: "johnsons-rule-flow-shop",
    name: "Johnson's Rule (Flow Shop)",
    category: "flow",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { jobs: DEFAULT_JOBS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: read each job's machine-1 time a and machine-2 time b",
        "place the job in set U when a ≤ b, otherwise in set V",
        "sort U by increasing a",
        "sort V by decreasing b",
        "concatenate the order U followed by V",
        "simulate both machines to get completion times and makespan",
        "done: this sequence minimizes the makespan",
    ],
    education: {
        intuition:
            "Two machines process every job in the same order. If a job is quick on the first machine, start it early so the second machine has work; if it is quick on the second machine, save it for the end so it drains the backlog. Johnson's rule turns that instinct into two sorted lists: jobs with a ≤ b go first in increasing a, and the rest go last in decreasing b.",
        invariants: [
            "Set U contains exactly the jobs with a ≤ b, and V the rest.",
            "U is ordered by increasing A time and V by decreasing B time.",
            "The final sequence is a permutation of all jobs, with U before V.",
        ],
        correctness:
            "Consider an optimal sequence and look at its first job. If that job has a > b, moving it to the end cannot increase the makespan, because its long B time is better overlapped at the tail; swapping it with the last job does not hurt. Repeating this pushes every a > b job to the end without increasing the makespan. Among the remaining a ≤ b jobs, an exchange argument shows that ordering by increasing a is optimal: swapping an adjacent out-of-order pair shortens the critical path on machine A. The symmetric argument for the tail gives decreasing b. Hence Johnson's order is optimal.",
        complexityRationale:
            "Classifying the jobs is linear, and the two sorts cost O(n log n) each. The makespan simulation is one pass. Memory holds the two sets and the sequence, O(n).",
        uses: [
            "Two-stage manufacturing and assembly lines",
            "Batch processing where every order visits two stations in the same sequence",
            "A building block for heuristic flow-shop scheduling with more machines",
        ],
        references: [
            "S. M. Johnson, Optimal Two- and Three-Stage Production Schedules with Setup Times Included, Naval Research Logistics Quarterly, 1954",
            "M. L. Pinedo, Scheduling: Theory, Algorithms, and Systems, flow-shop chapter",
        ],
        workedExample:
            "Jobs J1(3,2), J2(2,4), J3(5,1), J4(1,3), J5(4,2). U = {J4, J2} sorted by A time and V = {J1, J5, J3} sorted by decreasing B time, giving J4, J2, J1, J5, J3. The machine-A completions are 1, 3, 6, 10, 15 and the machine-B completions are 4, 8, 10, 12, 16, so the makespan is 16.",
    },
};

export default module;
