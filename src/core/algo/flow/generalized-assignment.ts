/**
 * generalized-assignment.ts - Generalized Assignment Problem (Branch and Bound)
 *
 * Assign every job to exactly one machine. A job consumes a machine-dependent
 * amount of capacity and pays a machine-dependent cost, and no machine may
 * exceed its capacity. Unlike the classic assignment problem the sizes differ
 * per machine, so the constraint matrix is not totally unimodular and the
 * problem is NP-hard. This module solves small instances exactly by depth-first
 * branch and bound with a per-job cheapest-feasible-machine lower bound.
 *
 * Time:  O(m^n) worst case, far less with pruning
 * Space: O(n + m)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            costs?: number[][];
            sizes?: number[][];
            capacities?: number[];
        } | null) ?? {};
    const costs: number[][] = task.costs ?? [
        [4, 6, 3, 5],
        [6, 4, 5, 3],
    ];
    const sizes: number[][] = task.sizes ?? [
        [2, 3, 1, 2],
        [3, 1, 2, 3],
    ];
    const capacities: number[] = task.capacities ?? [6, 6];
    const machineCount = capacities.length;
    const jobCount = costs[0]?.length ?? 0;

    const remaining = [...capacities];
    const assignment: number[] = new Array(jobCount).fill(-1);
    let bestCost = Infinity;
    let bestAssignment: number[] | null = null;
    let pruned = 0;
    let nodes = 0;
    let step = 0;

    const makeEntities = (currentJob: number, currentMachine: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let machine = 0; machine < machineCount; machine += 1) {
            entities.push({
                id: `machine-${machine}`,
                type: "cell" as const,
                label: `M${machine} cap${remaining[machine]}`,
                value: remaining[machine] ?? 0,
                state: remaining[machine] === 0 ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: machine, role: "machine", machine },
            });
        }
        for (let job = 0; job < jobCount; job += 1) {
            for (let machine = 0; machine < machineCount; machine += 1) {
                const size = sizes[machine]?.[job] ?? 0;
                const cost = costs[machine]?.[job] ?? 0;
                let state: EntityState = "idle";
                if (assignment[job] === machine) state = "sorted";
                if (job === currentJob && machine === currentMachine) state = "active";
                if (size > (remaining[machine] ?? 0)) state = "error";
                if (assignment[job] === machine && job === currentJob) state = "comparing";
                entities.push({
                    id: `job-${job}-machine-${machine}`,
                    type: "cell" as const,
                    label: `${cost}/${size}`,
                    value: cost,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: 1 + job,
                        col: machine,
                        role: "job",
                        job,
                        machine,
                        cost,
                        size,
                        assigned: assignment[job] === machine,
                    },
                });
            }
        }
        return entities;
    };

    const push = (
        description: string,
        line: number,
        currentJob = -1,
        currentMachine = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(currentJob, currentMachine),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                assignment: [...assignment],
                cost: assignment.reduce(
                    (total, machine, job) =>
                        total + (machine >= 0 ? (costs[machine]?.[job] ?? 0) : 0),
                    0,
                ),
                best: bestCost === Infinity ? -1 : bestCost,
                bestAssignment: bestAssignment ? [...bestAssignment] : [],
                remaining: [...remaining],
                pruned,
                nodes,
                rows: 1 + jobCount,
                cols: machineCount,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const lowerBound = (fromJob: number): number => {
        let bound = 0;
        for (let job = fromJob; job < jobCount; job += 1) {
            let cheapest = Infinity;
            for (let machine = 0; machine < machineCount; machine += 1) {
                if ((sizes[machine]?.[job] ?? Infinity) <= (remaining[machine] ?? 0)) {
                    cheapest = Math.min(cheapest, costs[machine]?.[job] ?? Infinity);
                }
            }
            if (cheapest === Infinity) return Infinity;
            bound += cheapest;
        }
        return bound;
    };

    function* recurse(job: number, cost: number): Generator<VisualFrame, void, unknown> {
        nodes += 1;
        if (job === jobCount) {
            const improved = cost < bestCost;
            if (improved) {
                bestCost = cost;
                bestAssignment = [...assignment];
            }
            yield push(
                improved
                    ? `Complete assignment with cost ${cost} is the new best.`
                    : `Complete assignment with cost ${cost} is not better than ${bestCost}.`,
                5,
                -1,
                -1,
                { leafCost: cost, improved },
            );
            return;
        }

        const bound = lowerBound(job);
        yield push(
            `Job ${job}: cost so far ${cost}, lower bound ${Number.isFinite(bound) ? bound : "∞"}.`,
            1,
            job,
            -1,
            { bound: Number.isFinite(bound) ? bound : -1 },
        );

        if (cost + bound >= bestCost) {
            pruned += 1;
            yield push(`Prune job ${job}: ${cost} + ${bound} ≥ best ${bestCost}.`, 4, job);
            return;
        }

        const feasible: number[] = [];
        for (let machine = 0; machine < machineCount; machine += 1) {
            if ((sizes[machine]?.[job] ?? Infinity) <= (remaining[machine] ?? 0)) {
                feasible.push(machine);
            }
        }
        yield push(
            feasible.length > 0
                ? `Job ${job} fits on machine(s) ${feasible.join(", ")}.`
                : `Job ${job} fits on no machine with the remaining capacity.`,
            2,
            job,
        );

        for (const machine of feasible) {
            const size = sizes[machine]?.[job] ?? 0;
            const edgeCost = costs[machine]?.[job] ?? 0;
            assignment[job] = machine;
            remaining[machine] = (remaining[machine] ?? 0) - size;
            yield push(
                `Assign job ${job} to machine ${machine}: size ${size}, cost ${edgeCost}.`,
                3,
                job,
                machine,
            );
            yield* recurse(job + 1, cost + edgeCost);
            remaining[machine] = (remaining[machine] ?? 0) + size;
            assignment[job] = -1;
        }
    }

    yield push(`Generalized assignment: ${jobCount} jobs on ${machineCount} machines.`, 0);
    yield* recurse(0, 0);
    yield push(
        `Done: least cost ${bestCost === Infinity ? "none" : bestCost} with assignment ${(bestAssignment as number[] | null)?.join(", ") ?? "none"}; ${pruned} branch(es) pruned.`,
        6,
        -1,
        -1,
        { optimal: bestCost !== Infinity },
    );
}

const module: AlgorithmModule = {
    id: "generalized-assignment",
    name: "Generalized Assignment",
    category: "flow",
    complexity: { time: "O(m^n) worst case", space: "O(n + m)" },
    defaultInput: {
        costs: [
            [4, 6, 3, 5],
            [6, 4, 5, 3],
        ],
        sizes: [
            [2, 3, 1, 2],
            [3, 1, 2, 3],
        ],
        capacities: [6, 6],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "best ← ∞; remaining capacity ← capacities",
        "recurse on the next job j, starting at j = 0",
        "for each machine i with size[i][j] ≤ remaining[i]:",
        "assign j to i, subtract its size, add its cost",
        "prune the branch when cost + lower bound ≥ best",
        "if j was the last job, update best and remember the assignment",
        "done: report the least-cost feasible assignment",
    ],
    education: {
        intuition:
            "Branch and bound assigns jobs one at a time. Whenever a machine has room, the algorithm tries it, updating capacities and cost, and recurses. A cheap optimistic estimate of the remaining cost decides whether a branch is worth exploring: if even the most optimistic completion cannot beat the best known solution, the whole subtree is discarded.",
        invariants: [
            "remaining[i] equals capacity[i] minus the sizes already assigned to machine i.",
            "assignment[j] is the machine chosen for job j at the current node, or -1 if undecided.",
            "bestCost is the cheapest complete feasible assignment found so far.",
            "The lower bound never exceeds the cost of any feasible completion of the node.",
        ],
        correctness:
            "Every complete feasible assignment is visited by exactly one root-to-leaf path, because each job is assigned to one machine in turn. Pruning only removes a subtree when cost plus an admissible lower bound is at least the incumbent, so no strictly better solution can be lost. When the search ends, the incumbent is therefore optimal.",
        complexityRationale:
            "Without pruning the recursion tree has m^n leaves, one per assignment, and each node costs O(n·m) for the bound, so the worst case is exponential. The bound and the incumbent usually cut most of the tree on small instances. The recursion depth is n and the state is a few arrays, giving linear space.",
        uses: [
            "Assigning tasks to heterogeneous servers with memory limits",
            "Distributing orders across vehicles with different capacities",
            "Ad placement and resource allocation with per-machine costs",
        ],
        references: [
            "Ross and Soland, A Branch and Bound Algorithm for the Generalized Assignment Problem, 1975",
            "Martello and Toth, Knapsack Problems: Algorithms and Computer Implementations, 1990",
        ],
        workedExample:
            "For two machines of capacity 6 and four jobs with sizes [2,3,1,2] and [3,1,2,3], the cheapest feasible assignment costs 14: job 0 on M0, job 1 on M1, job 2 on M0, job 3 on M1. The branch that puts every job on M0 is pruned as soon as its size exceeds 6.",
    },
};

export default module;
