/**
 * multiprocessor-scheduling-dp.ts – Minimum Makespan on Identical Machines
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Assign n jobs with processing times p[0..n-1] to k identical machines so that
 * the largest machine load (the makespan) is as small as possible. The search
 * state is the job index plus the current load of every machine:
 *
 *   solve(i, loads) = max(loads)                              if i = n
 *   solve(i, loads) = min over m of solve(i + 1, loads + p[i] on m)
 *
 * Load vectors that repeat are memoized, so each state is expanded once. The
 * problem is NP-hard, but the DP is exact and fast for small instances.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n) states in the worst case
 *   Space: O(k^n) for the memo table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per machine, with height equal to its load.
 *   - The machine being tried is YELLOW (comparing).
 *   - The machine that gave the best continuation is PINK (pivot).
 *   - The final optimal assignment is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The optimal makespan is at least the largest job and at least the
 *     average load.
 *   - With two machines the problem is the partition problem.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * The multiprocessor scheduling generator.
 *
 * @param input `{ jobs, machines }` – processing times and machine count.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { jobs?: number[]; machines?: number } | null) ?? {};
    const jobs = (task.jobs ?? [3, 2, 2, 1, 1])
        .filter((value) => Number.isFinite(value) && value > 0)
        .map((value) => Math.trunc(value))
        .slice(0, 8);
    if (jobs.length === 0) jobs.push(1);
    const machines = Math.min(Math.max(Math.trunc(task.machines ?? 3), 2), 4);

    const loads = new Array<number>(machines).fill(0);
    const memo = new Map<string, number>();
    const choice = new Map<string, number>();
    const budget = 600;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = loads.map((load, index) => ({
            id: `machine-${index}`,
            type: "bar" as const,
            label: `M${index}:${load}`,
            value: load,
            state: states.get(index) ?? (load > 0 ? "visited" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta,
        };
    };

    const keyOf = (index: number): string => `${index}|${loads.join(",")}`;

    const solve = function* (index: number): Generator<VisualFrame, number, unknown> {
        if (index === jobs.length) {
            const makespan = Math.max(...loads);
            if (step < budget) {
                yield snapshot(
                    3,
                    `All jobs placed: makespan = ${makespan}.`,
                    new Map(loads.map((_, machine) => [machine, "sorted" as EntityState])),
                    { makespan },
                );
            }
            return makespan;
        }

        const key = keyOf(index);
        if (memo.has(key)) {
            const cached = memo.get(key) ?? 0;
            if (step < budget) {
                yield snapshot(
                    1,
                    `Memo hit at job ${index} with loads [${loads.join(", ")}]: best makespan ${cached}.`,
                    new Map(),
                    { cached },
                );
            }
            return cached;
        }

        if (step < budget) {
            yield snapshot(
                3,
                `Assign job ${index} (length ${jobs[index]}) to one of ${machines} machines.`,
                new Map(),
                { job: index },
            );
        }

        let best = Number.POSITIVE_INFINITY;
        let bestMachine = 0;
        for (let machine = 0; machine < machines; machine += 1) {
            loads[machine] = (loads[machine] ?? 0) + (jobs[index] ?? 0);
            if (step < budget) {
                yield snapshot(
                    2,
                    `Try job ${index} on machine ${machine}: load becomes ${loads[machine]}.`,
                    new Map([[machine, "comparing" as EntityState]]),
                    { machine, load: loads[machine] ?? 0 },
                );
            }
            const candidate = yield* solve(index + 1);
            loads[machine] = (loads[machine] ?? 0) - (jobs[index] ?? 0);
            if (candidate < best) {
                best = candidate;
                bestMachine = machine;
                if (step < budget) {
                    yield snapshot(
                        4,
                        `Machine ${machine} yields makespan ${candidate}, the best so far for job ${index}.`,
                        new Map([[machine, "pivot" as EntityState]]),
                        { best, machine },
                    );
                }
            }
        }

        memo.set(key, best);
        choice.set(key, bestMachine);
        if (step < budget) {
            yield snapshot(
                5,
                `Store ${best} for job ${index} with loads [${loads.join(", ")}]; undo the last placement.`,
                new Map(),
                { best, machine: bestMachine },
            );
        }
        return best;
    };

    yield snapshot(
        0,
        `Minimize the makespan of ${jobs.length} jobs on ${machines} machines.`,
        new Map(),
        {
            jobs: [...jobs],
            machines,
        },
    );

    const optimum = yield* solve(0);

    const assignment: number[] = [];
    const replay = new Array<number>(machines).fill(0);
    for (let index = 0; index < jobs.length; index += 1) {
        const key = `${index}|${replay.join(",")}`;
        const machine = choice.get(key) ?? 0;
        assignment.push(machine);
        replay[machine] = (replay[machine] ?? 0) + (jobs[index] ?? 0);
    }

    loads.splice(0, loads.length, ...replay);
    yield snapshot(
        6,
        `Done: optimal makespan ${optimum}; job ${jobs.map((job, index) => `${job}→M${assignment[index]}`).join(", ")}.`,
        new Map(replay.map((_, machine) => [machine, "sorted" as EntityState])),
        { makespan: optimum, assignment: [...assignment], loads: [...replay] },
    );
}

/** The multiprocessor scheduling module, registered with the engine. */
const module: AlgorithmModule = {
    id: "multiprocessor-scheduling-dp",
    name: "Multiprocessor Scheduling (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(k^n)", space: "O(k^n)" },
    defaultInput: { jobs: [3, 2, 2, 1, 1], machines: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "set up job times p[0..n-1] and k identical machines with loads 0",
        "key <- (i, loads); if the key is memoized, return its value",
        "for each machine m: add job i to loads[m] and recurse on i + 1",
        "solve(i, loads): if i equals n, return the maximum load",
        "keep the machine whose continuation gives the smallest makespan",
        "store the best makespan for this key and undo the load change",
        "done: the makespan at the root is optimal; replay the recorded machines for an assignment",
    ],
    education: {
        intuition:
            "Placing jobs one at a time, the only thing the future cares about is how loaded each machine already is. Two partial schedules with the same loads are interchangeable, so memoizing on the load vector collapses the search. The recursion tries every machine for the next job and keeps the choice with the smallest eventual makespan.",
        invariants: [
            "loads[m] is the total processing time assigned to machine m so far.",
            "The memo value for a state is the best makespan achievable from it.",
            "Every complete assignment corresponds to exactly one path through the recursion.",
        ],
        correctness:
            "The base case returns the makespan of a complete assignment. The recursive case takes the minimum over all machines for the next job, and by induction each subcall returns the best makespan for its load vector. Taking the minimum therefore returns the best makespan overall, and the recorded choices reconstruct an assignment that attains it.",
        complexityRationale:
            "At depth i there are at most k^i load vectors, so the whole tree has O(k^n) states and each state tries k machines, giving O(k^n) time up to the k factor. The memo table holds one entry per state, which is O(k^n) space.",
        uses: [
            "Load balancing across servers, workers, or machines",
            "Partitioning a data set into balanced shards",
            "Teaching memoization on a vector-valued state",
        ],
        references: [
            "Graham, 'Bounds on multiprocessing timing anomalies', SIAM Journal on Applied Mathematics (1969)",
            "Garey and Johnson, Computers and Intractability, problem SS8",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "With jobs 3, 2, 2, 1, 1 on three machines, the total is 9 so the makespan is at least 3. Assigning 3 to M0, 2 to M1, 2 to M2, then 1 and 1 to different machines gives loads 3, 3, 3, which meets the bound and is therefore optimal.",
    },
};

export default module;
