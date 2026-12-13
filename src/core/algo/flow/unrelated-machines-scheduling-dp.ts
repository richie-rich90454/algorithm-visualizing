/**
 * unrelated-machines-scheduling-dp.ts – Two-machine scheduling with a DP
 *
 * Each job has its own processing time on machine 1 and on machine 2. A
 * schedule is just an assignment of jobs to machines, so the state is the pair
 * of loads. Processing jobs one at a time branches each state two ways, merges
 * states with the same load on machine 1, and prunes a state when another
 * state has both loads no larger, leaving only the Pareto frontier.
 *
 * Time:  O(n·P) with P the total processing time
 * Space: O(P)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface State {
    load1: number;
    load2: number;
    assign: number[];
}

interface Task {
    jobs?: Array<[number, number]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const jobs: Array<[number, number]> =
        task.jobs !== undefined
            ? task.jobs.map(([a, b]) => [Math.max(0, Math.floor(a)), Math.max(0, Math.floor(b))])
            : [
                  [3, 5],
                  [4, 2],
                  [2, 6],
                  [5, 3],
              ];

    let step = 0;
    let frontier = new Map<number, State>([[0, { load1: 0, load2: 0, assign: [] }]]);

    const stateCells = (states: State[], hot: number): VisualEntity[] =>
        states.map((state, index) => ({
            id: `state-${index}`,
            type: "cell" as const,
            label: `${state.load1}|${state.load2}`,
            value: state.load1,
            state: (index === hot ? "comparing" : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, load1: state.load1, load2: state.load2 },
        }));

    const jobCell = (index: number, hot: boolean): VisualEntity => ({
        id: "job",
        type: "cell" as const,
        label: index < jobs.length ? `job ${index}: (${jobs[index]?.[0]}, ${jobs[index]?.[1]})` : "all jobs placed",
        value: index,
        state: (hot ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0 },
    });

    const snap = (
        description: string,
        line: number,
        states: State[],
        extra: Record<string, number | string | boolean> = {},
        hot = -1,
        jobIndex = -1,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: [...stateCells(states, hot), jobCell(jobIndex, jobIndex >= 0)],
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid" as const,
            meta: { states: states.length, merges: 0, pruned: 0, ...extra },
        };
        step += 1;
        return frame;
    };

    const initial = [...frontier.values()];
    yield snap("Start with one state: both machines idle and no job placed.", 0, initial);

    for (let index = 0; index < jobs.length; index += 1) {
        const [p1, p2] = jobs[index] as [number, number];
        const current = [...frontier.values()];
        yield snap(
            `Next job ${index} needs ${p1} on machine 1 or ${p2} on machine 2; frontier has ${current.length} state(s).`,
            1,
            current,
            { job: index },
            -1,
            index,
        );

        const branched: State[] = [];
        for (const state of current) {
            branched.push({ load1: state.load1 + p1, load2: state.load2, assign: [...state.assign, 0] });
            branched.push({ load1: state.load1, load2: state.load2 + p2, assign: [...state.assign, 1] });
        }
        yield snap(
            `Branch every state twice: ${branched.length} candidate(s) before merging.`,
            2,
            branched,
            { job: index },
            -1,
            index,
        );

        const merged = new Map<number, State>();
        let merges = 0;
        for (const state of branched) {
            const known = merged.get(state.load1);
            if (!known) {
                merged.set(state.load1, state);
            } else {
                merges += 1;
                if (state.load2 < known.load2) merged.set(state.load1, state);
            }
        }
        const mergedList = [...merged.values()];
        yield snap(
            `Merge states with the same machine-1 load, keeping the smaller machine-2 load: ${merges} merge(s), ${mergedList.length} state(s).`,
            3,
            mergedList,
            { job: index, merges },
            -1,
            index,
        );

        const sorted = [...merged.entries()].sort((a, b) => a[0] - b[0]);
        const kept = new Map<number, State>();
        let bestLoad2 = Infinity;
        let pruned = 0;
        for (const [load1, state] of sorted) {
            if (state.load2 < bestLoad2) {
                kept.set(load1, state);
                bestLoad2 = state.load2;
            } else {
                pruned += 1;
            }
        }
        frontier = kept;
        yield snap(
            `Prune dominated states: ${pruned} removed, frontier is now ${[...kept.values()].map((state) => `(${state.load1}, ${state.load2})`).join(", ")}.`,
            4,
            [...kept.values()],
            { job: index, pruned },
            -1,
            index,
        );
    }

    let best: State | null = null;
    let bestMakespan = Infinity;
    for (const [load1, state] of frontier) {
        const makespan = Math.max(load1, state.load2);
        if (makespan < bestMakespan) {
            bestMakespan = makespan;
            best = state;
        }
    }
    const chosen: State = best ?? { load1: 0, load2: 0, assign: [] };
    yield snap(
        `Choose the frontier state with the smallest makespan: ${bestMakespan}.`,
        5,
        [...frontier.values()],
        { makespan: bestMakespan, assignment: chosen.assign.join(",") },
    );

    const assignmentCells: VisualEntity[] = chosen.assign.map((machine, index) => ({
        id: `assign-${index}`,
        type: "cell" as const,
        label: `job ${index} → M${machine + 1}`,
        value: machine,
        state: "sorted" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 2, col: index },
    }));
    yield {
        stepNumber: step,
        entities: [...stateCells([chosen], 0), jobCell(jobs.length, false), ...assignmentCells],
        edges: [],
        description: `Done: optimal makespan ${bestMakespan} with machine loads (${chosen.load1}, ${chosen.load2}).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { makespan: bestMakespan, states: frontier.size, merges: 0, pruned: 0, assignment: chosen.assign.join(",") },
    };
}

const module: AlgorithmModule = {
    id: "unrelated-machines-scheduling-dp",
    name: "Unrelated Machines Scheduling (2 Machines, DP)",
    category: "flow",
    complexity: { time: "O(n·P)", space: "O(P)" },
    defaultInput: {
        jobs: [
            [3, 5],
            [4, 2],
            [2, 6],
            [5, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the frontier with one state: both machines idle",
        "take the next job with its two processing times",
        "branch: place the job on machine 1 or on machine 2",
        "merge states with equal load on machine 1 and keep the smaller load on machine 2",
        "discard states dominated in both loads by another state",
        "after the last job, choose the state with the smallest makespan",
        "done: report the optimal assignment and its makespan",
    ],
    education: {
        intuition:
            "With two machines and jobs that run at different speeds on each, a schedule is a binary assignment. The makespan is the larger of the two machine loads, so a state is fully described by the pair of loads. Branching on each job and keeping only the Pareto frontier of load pairs avoids exploring assignments that can never be better.",
        invariants: [
            "Every frontier state is achievable by some assignment of the jobs seen so far.",
            "No frontier state is dominated: no other state has both loads less than or equal.",
            "For every achievable load on machine 1, the frontier keeps the smallest machine-2 load.",
        ],
        correctness:
            "The initial state is the empty assignment. The branch step generates exactly the assignments extended by one job on either machine, and the merge keeps, for each machine-1 load, the assignment with the smallest machine-2 load; the discarded one can never lead to a smaller makespan because future jobs add the same amounts to both. The dominance prune removes a state only when another state has both loads no larger, which is at least as good for every continuation. By induction the frontier after every job represents exactly the nondominated achievable load pairs, so the best makespan at the end is optimal.",
        complexityRationale:
            "Machine-1 loads are integers from 0 to the sum of the first processing times, so the map has at most P + 1 distinct keys, where P is the total processing time. Each job does a constant amount of work per state for branching, merging, and pruning, and sorting the merged states costs O(P log P), giving O(n P log P) worst case and O(n P) with the frontier kept sorted. The frontier and assignment lists use O(P) space.",
        uses: [
            "Load balancing on heterogeneous servers",
            "Teaching multiobjective state pruning",
            "Small exact benchmarks for scheduling heuristics",
        ],
        references: [
            "Graham, Lawler, Lenstra, and Rinnooy Kan, Optimization and Approximation in Deterministic Sequencing and Scheduling (1979)",
            "Lenstra, Shmoys, and Tardos, Approximation Algorithms for Scheduling Unrelated Parallel Machines, Mathematical Programming (1990)",
        ],
        workedExample:
            "Jobs (3,5), (4,2), (2,6), (5,3). Putting jobs 0 and 2 on machine 1 gives 3 + 2 = 5, and jobs 1 and 3 on machine 2 gives 2 + 3 = 5, for makespan 5. The frontier pruning is what makes this cheap: after each job only the nondominated load pairs survive, and the DP proves that no assignment beats 5.",
    },
};

export default module;
