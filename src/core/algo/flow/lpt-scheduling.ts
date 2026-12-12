/**
 * lpt-scheduling.ts – Longest Processing Time first scheduling.
 *
 * Assign independent jobs to identical machines by sorting them from longest
 * to shortest and always placing the next job on the currently least loaded
 * machine. The resulting makespan is at most 4/3 - 1/(3m) times optimal, and
 * the list schedule itself is a simple greedy heuristic.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: number[]; machines?: number } | null) ?? {};
    const jobs = task.jobs ?? [7, 5, 4, 3, 2, 2];
    const machineCount = Math.max(1, task.machines ?? 3);

    const sorted = [...jobs].sort((a, b) => b - a);
    const loads = new Array<number>(machineCount).fill(0);
    const assigned: number[][] = Array.from({ length: machineCount }, () => []);
    let step = 0;

    const bars = (active = -1): VisualEntity[] =>
        loads.map((load, index) => ({
            id: `machine-${index}`,
            type: "bar" as const,
            label: `M${index}: ${load}`,
            value: load,
            state: index === active ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, load, jobs: (assigned[index] ?? []).join(",") },
        }));

    const snap = (line: number, description: string, active = -1): VisualFrame => ({
        stepNumber: step++,
        entities: bars(active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            machines: machineCount,
            makespan: Math.max(0, ...loads),
            loads: [...loads],
            assigned: assigned.map((list) => list.join(",")),
        },
    });

    yield snap(0, `Sorted ${jobs.length} jobs from longest to shortest: [${sorted.join(", ")}].`);
    yield snap(1, `${machineCount} identical machines start empty.`);

    for (const job of sorted) {
        yield snap(2, `Next job has processing time ${job}.`);
        let best = 0;
        for (let index = 1; index < machineCount; index += 1) {
            if ((loads[index] ?? 0) < (loads[best] ?? 0)) {
                best = index;
            }
        }
        yield snap(3, `Machine M${best} has the smallest load (${loads[best]}), so it is chosen.`, best);
        loads[best] = (loads[best] ?? 0) + job;
        assigned[best]?.push(job);
        yield snap(4, `Assigned job ${job} to M${best}; its load is now ${loads[best]}.`, best);
    }

    const makespan = Math.max(0, ...loads);
    yield snap(5, `Done: makespan ${makespan} with loads [${loads.join(", ")}].`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Long tasks dominate the makespan, so place them first while machines are still empty. Sorting jobs from longest to shortest and always choosing the least loaded machine keeps the machine loads balanced. This is the classic LPT list-scheduling heuristic.",
        invariants: [
            "Each job is assigned exactly once.",
            "The chosen machine has the minimum load among all machines before the assignment.",
            "The makespan equals the maximum machine load after the last assignment.",
        ],
        correctness:
            "LPT does not promise an optimal makespan, but it has a proven approximation bound: the greedy schedule is at most 4/3 - 1/(3m) times the optimum for m machines. The proof compares the last job on the critical machine with the average load and uses the fact that jobs are processed in decreasing order.",
        complexityRationale:
            "Sorting costs O(n log n). Each of the n jobs scans m machines, giving O(n·m), and the loads and assignments use O(n + m) space.",
        uses: [
            "Batch scheduling on identical servers",
            "Distributing map tasks across workers",
            "Load balancing in parallel build systems",
        ],
        references: [
            "Graham, Bounds on multiprocessing timing anomalies, 1969",
            "Pinedo, Scheduling: Theory, Algorithms, and Systems",
        ],
        workedExample:
            "Jobs [7, 5, 4, 3, 2, 2] on 3 machines: 7, 5, and 4 go to separate machines, 3 joins the 7, 2 joins the 5, and 2 joins the 4. Loads end at [10, 7, 6], so the makespan is 10 while the average load is only 7.67.",
    },
    id: "lpt-scheduling",
    name: "Longest Processing Time Scheduling",
    category: "flow",
    complexity: { time: "O(n log n + n·m)", space: "O(n + m)" },
    defaultInput: { jobs: [7, 5, 4, 3, 2, 2], machines: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "sort jobs in decreasing processing time",
        "start m machines with load 0",
        "for each job in sorted order",
        "pick the machine with the smallest load",
        "add the job's time to that machine",
        "done: the makespan is the largest machine load",
    ],
};

export default module;
