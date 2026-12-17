/**
 * morsel-driven-parallelism.ts - Morsel-Driven Parallelism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A query pipeline is cut into small horizontal pieces called morsels, each
 * one a slice of tuples that flows through the whole operator chain. A pool of
 * worker threads pulls morsels from a shared queue, and a worker that finishes
 * early simply takes the next one, so the work balances itself without any
 * static partitioning. This module simulates the scheduling: each morsel has a
 * cost, every free worker grabs the next morsel, and the makespan is the
 * latest finish time.
 *
 *   makespan = max over workers of the sum of their morsel costs
 *
 * Because assignment is greedy, the makespan is never below the ideal average
 * load total / W, and it can exceed it when a late heavy morsel lands on an
 * already busy worker. That imbalance is exactly what the visualization shows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(P * W) for P morsels scheduled onto W workers, plus O(P * T) for
 *          drawing the Gantt cells up to makespan T
 *   Space: O(P + W + T * W) for the schedule and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a Gantt chart: one row per worker, one column per time unit.
 *   - A busy cell is BLUE (visited); the morsel just assigned is YELLOW
 *     (comparing); an idle cell is GRAY (unvisited).
 *   - meta carries the per-worker finish times, the makespan, and the schedule.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    morselCosts?: number[];
    workers?: number;
}

interface Assignment {
    morsel: number;
    worker: number;
    start: number;
    finish: number;
}

const DEFAULT_COSTS = [5, 3, 2, 2, 1, 1, 4, 2];
const DEFAULT_WORKERS = 3;

function normalize(input: unknown): { costs: number[]; workers: number } {
    const task = (input as Task | null) ?? {};
    const costs: number[] = [];
    if (Array.isArray(task.morselCosts)) {
        for (const entry of task.morselCosts) {
            const cost = Math.trunc(Number(entry));
            if (Number.isFinite(cost) && cost > 0) costs.push(Math.min(9, cost));
            if (costs.length >= 12) break;
        }
    }
    const workers = Number.isFinite(task.workers)
        ? Math.max(1, Math.min(4, Math.trunc(Number(task.workers))))
        : DEFAULT_WORKERS;
    return { costs: costs.length > 0 ? costs : [...DEFAULT_COSTS], workers };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { costs, workers } = normalize(input);
    const free = new Array<number>(workers).fill(0);
    const assignments: Assignment[] = [];
    const total = costs.reduce((sum, cost) => sum + cost, 0);
    let activeMorsel = -1;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const cols = Math.max(1, ...assignments.map((assignment) => assignment.finish));
        const entities: VisualEntity[] = [];
        for (let row = 0; row < workers; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const here = assignments.find(
                    (assignment) =>
                        assignment.worker === row &&
                        assignment.start <= col &&
                        col < assignment.finish,
                );
                let state: EntityState = "unvisited";
                if (here) state = here.morsel === activeMorsel ? "comparing" : "visited";
                entities.push({
                    id: `w${row}-t${col}`,
                    type: "cell",
                    label: here ? `m${here.morsel}` : ".",
                    value: here ? here.morsel : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, morsel: here ? here.morsel : -1, busy: Boolean(here) },
                });
            }
        }
        const makespan = Math.max(0, ...free);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: workers,
                cols,
                workers,
                costs: [...costs],
                workerFree: [...free],
                makespan,
                ideal: Number((total / workers).toFixed(6)),
                efficiency: makespan > 0 ? Number((total / workers / makespan).toFixed(6)) : 1,
                schedule: assignments.map(
                    (assignment) =>
                        `m${assignment.morsel}:w${assignment.worker}:${assignment.start}-${assignment.finish}`,
                ),
                queueLength: costs.length - assignments.length,
                activeMorsel,
                ...extra,
            },
        };
    };

    yield snap(
        `Read ${costs.length} morsel(s) with total cost ${total} and ${workers} worker(s).`,
        0,
    );

    for (let morsel = 0; morsel < costs.length; morsel += 1) {
        activeMorsel = morsel;
        yield snap(`Take morsel ${morsel} (cost ${costs[morsel]}) from the shared queue.`, 1);

        let chosen = 0;
        for (let worker = 1; worker < workers; worker += 1) {
            if (free[worker]! < free[chosen]!) chosen = worker;
        }
        yield snap(
            `Worker ${chosen} is free at time ${free[chosen]}; it has the smallest finish time (ties go to the lowest index).`,
            3,
            { chosenWorker: chosen },
        );

        const start = free[chosen]!;
        const finish = start + costs[morsel]!;
        free[chosen] = finish;
        assignments.push({ morsel, worker: chosen, start, finish });
        yield snap(`Morsel ${morsel} runs on worker ${chosen} from ${start} to ${finish}.`, 4, {
            chosenWorker: chosen,
            start,
            finish,
        });

        yield snap(
            `Worker ${chosen} is free again at ${finish} and will take the next morsel.`,
            5,
            {
                chosenWorker: chosen,
            },
        );
        yield snap(
            `${costs.length - morsel - 1} morsel(s) remain in the pipeline; keep scheduling.`,
            2,
        );
    }

    activeMorsel = -1;
    const makespan = Math.max(...free);
    yield snap(
        `Makespan ${makespan} versus ideal ${(total / workers).toFixed(3)}; efficiency ${(total / workers / makespan).toFixed(3)}.`,
        6,
    );
    yield snap(`Done: ${assignments.length} morsel(s) processed across ${workers} worker(s).`, 7);
}

const module: AlgorithmModule = {
    id: "morsel-driven-parallelism",
    name: "Morsel-Driven Parallelism",
    category: "databases",
    complexity: { time: "O(P · W + P · T)", space: "O(P + W + T · W)" },
    defaultInput: { morselCosts: DEFAULT_COSTS, workers: DEFAULT_WORKERS },
    visualType: "grid",
    run,
    pseudocode: [
        "input: morsels with costs and W worker threads",
        "take the next morsel from the shared queue",
        "while morsels remain or a worker is busy",
        "pick a free worker for the morsel",
        "run the morsel's pipeline from start to start + cost",
        "the worker becomes free and takes the next morsel",
        "makespan <- the latest finish; report the balance",
        "done: every morsel ran exactly once on one worker",
    ],
    education: {
        intuition:
            "Static partitioning breaks when the data is skewed: one thread gets a slow slice and everyone waits for it. Morsel-driven execution keeps the pieces small and hands them out on demand, so a fast worker keeps taking work until the queue is empty. The Gantt chart shows the resulting imbalance directly: idle gaps in a row mean that worker finished early, and a long tail means the last morsel was heavy.",
        invariants: [
            "Each morsel appears in exactly one assignment.",
            "A worker's assignments never overlap in time.",
            "A worker's finish time equals the sum of the costs assigned to it.",
            "The makespan is at least the ideal load total / W.",
        ],
        correctness:
            "The queue hands out morsels in order and each is assigned to exactly one worker, so the schedule is a partition of the work. A worker is only chosen when it is free, and its finish time advances by exactly the morsel cost, so intervals on one row cannot overlap and the row's final time is its load. The makespan, the maximum load, is therefore the completion time of the whole pipeline, and since the total work is fixed, no schedule can finish before total / W: the greedy schedule is within a factor of the optimum. The test re-simulates the greedy rule independently and checks every invariant.",
        complexityRationale:
            "Scheduling each of P morsels scans W worker times, and drawing each frame visits every cell of the Gantt chart, which has T columns and W rows. The schedule and the worker array hold one entry per morsel and per worker, and every emitted frame copies them.",
        uses: [
            "Parallel query execution in modern analytical database engines",
            "NUMA-aware task scheduling with local queues",
            "Work-stealing runtimes and thread pools",
            "Load balancing for skewed data pipelines",
        ],
        references: [
            "V. Leis, P. Boncz, A. Kemper, T. Neumann, Morsel-Driven Parallelism: A NUMA-Aware Query Evaluation Framework for the Many-Core Age, SIGMOD 2014",
            "R. Blumofe and C. Leiserson, Scheduling Multithreaded Computations by Work Stealing, JACM 1999",
            "M. Drozdowski, Scheduling for Parallel Processing, 2009",
        ],
        workedExample:
            "With costs 5, 3, 2, 2 on two workers, morsel 0 goes to worker 0 (finish 5), morsel 1 to worker 1 (finish 3), morsel 2 to worker 1 (finish 5), and morsel 3 to worker 0 (finish 7). The loads are 7 and 5, so the makespan is 7 while the ideal is 6: the last morsel tipped the balance.",
    },
};

export default module;
