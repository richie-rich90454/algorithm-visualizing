/**
 * quadratic-assignment-exact.ts – Quadratic Assignment by Branch and Bound
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The quadratic assignment problem (QAP) places n facilities on n locations.
 * A flow matrix A says how much traffic moves between facilities and a
 * distance matrix B says how far locations are apart, so the cost of a
 * placement pi is the sum of A[i][j] * B[pi(i)][pi(j)] over all pairs. Unlike
 * the linear assignment problem, the cost couples two decisions, so this module
 * searches the n! placements with branch and bound. After assigning a facility
 * it charges every interaction with already placed facilities, and it prunes a
 * branch when an optimistic completion cannot beat the best placement found.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * n^2) worst case, far less with pruning
 *   Space: O(n^2) for the matrices and O(n) for the search stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per facility shows its location, or "-" when unassigned.
 *   - The facility being placed is YELLOW (comparing).
 *   - A pruned branch flashes RED (error).
 *   - The best complete placement is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bound is optimistic, so pruning never discards an optimum.
 *   - With zero flow off the diagonal it reduces to the linear assignment problem.
 *   - QAP contains the traveling salesman problem as a special case.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Input shape: two square matrices plus optional labels. */
interface QapInput {
    a?: number[][];
    b?: number[][];
    labels?: string[];
}

/** Read a matrix entry with a safe default. */
function at(matrix: number[][], row: number, col: number): number {
    return matrix[row]?.[col] ?? 0;
}

/** Cost of a complete placement. */
export function placementCost(a: number[][], b: number[][], permutation: number[]): number {
    let total = 0;
    for (let i = 0; i < permutation.length; i += 1) {
        for (let j = 0; j < permutation.length; j += 1) {
            total += at(a, i, j) * at(b, permutation[i] as number, permutation[j] as number);
        }
    }
    return total;
}

/** One facility cell plus a cost cell. */
function cells(
    permutation: number[],
    labels: string[],
    cost: number,
    best: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const out: VisualEntity[] = permutation.map((location, facility) => ({
        id: `facility-${facility}`,
        type: "cell" as const,
        label: `${labels[facility] ?? `f${facility}`}->${location < 0 ? "-" : location}`,
        value: location,
        state: states.get(facility) ?? (location < 0 ? "unvisited" : "visited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: facility },
    }));
    out.push({
        id: "cost",
        type: "cell" as const,
        label: `cost ${Number.isFinite(cost) ? cost : "-"}`,
        value: Number.isFinite(cost) ? cost : -1,
        state: "highlight",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0 },
    });
    out.push({
        id: "best",
        type: "cell" as const,
        label: `best ${Number.isFinite(best) ? best : "-"}`,
        value: Number.isFinite(best) ? best : -1,
        state: "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 1 },
    });
    return out;
}

/**
 * The QAP generator.
 *
 * @param input `{ a, b, labels }` – flow matrix, distance matrix, and optional
 *        facility names.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QapInput | null) ?? {};
    const a = task.a ?? [
        [0, 2, 3, 1],
        [2, 0, 1, 4],
        [3, 1, 0, 2],
        [1, 4, 2, 0],
    ];
    const b = task.b ?? [
        [0, 1, 2, 3],
        [1, 0, 2, 1],
        [2, 2, 0, 1],
        [3, 1, 1, 0],
    ];
    const n = Math.min(6, Math.max(2, Math.min(a.length, b.length)));
    const labels = (task.labels ?? Array.from({ length: n }, (_, i) => `f${i}`)).slice(0, n);

    const permutation: number[] = new Array(n).fill(-1);
    const used: boolean[] = new Array(n).fill(false);
    let best = Infinity;
    let bestPermutation: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        cost: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(permutation, labels, cost, best, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { cost, best, ...meta },
    });

    yield frame(
        `Quadratic assignment on ${n} facilities and ${n} locations – searching placements with branch and bound.`,
        0,
        0,
        new Map(),
        { assigned: 0 },
    );

    const search = function* (
        facility: number,
        current: number,
    ): Generator<VisualFrame, void, unknown> {
        if (facility === n) {
            if (current < best) {
                best = current;
                bestPermutation = [...permutation];
            }
            yield frame(
                `Complete placement ${permutation.join(",")} costs ${current} – new best ${best}.`,
                5,
                current,
                new Map(permutation.map((_, index) => [index, "sorted" as EntityState])),
                { assigned: n },
            );
            return;
        }

        for (let location = 0; location < n; location += 1) {
            if (used[location]) {
                continue;
            }
            permutation[facility] = location;
            used[location] = true;
            let added = at(a, facility, facility) * at(b, location, location);
            for (let j = 0; j < facility; j += 1) {
                const placed = permutation[j] as number;
                added += at(a, facility, j) * at(b, location, placed);
                added += at(a, j, facility) * at(b, placed, location);
            }
            const cost = current + added;

            yield frame(
                `Assign ${labels[facility]} to location ${location} – a free slot.`,
                1,
                current,
                new Map([[facility, "comparing"]]),
                { assigned: facility + 1 },
            );

            yield frame(
                `Interactions with placed facilities add ${added} (cost ${cost}).`,
                2,
                cost,
                new Map([[facility, "active"]]),
                { assigned: facility + 1, added },
            );

            // Optimistic completion: each remaining facility takes its cheapest
            // free location, counting only interactions with placed facilities.
            let bound = cost;
            for (let i = facility + 1; i < n; i += 1) {
                let cheapest = Infinity;
                for (let l = 0; l < n; l += 1) {
                    if (used[l]) {
                        continue;
                    }
                    let candidate = at(a, i, i) * at(b, l, l);
                    for (let j = 0; j <= facility; j += 1) {
                        const placed = permutation[j] as number;
                        candidate += at(a, i, j) * at(b, l, placed);
                        candidate += at(a, j, i) * at(b, placed, l);
                    }
                    cheapest = Math.min(cheapest, candidate);
                }
                bound += Number.isFinite(cheapest) ? cheapest : 0;
            }

            yield frame(
                `Partial assignment ${permutation.map((value) => (value < 0 ? "-" : value)).join(",")} has cost ${cost} and optimistic bound ${bound}.`,
                3,
                cost,
                new Map([[facility, "active"]]),
                { assigned: facility + 1, bound },
            );

            if (bound < best) {
                yield* search(facility + 1, cost);
            } else {
                yield frame(
                    `Prune: bound ${bound} cannot beat the best ${best}.`,
                    4,
                    cost,
                    new Map([[facility, "error"]]),
                    { assigned: facility + 1, bound },
                );
            }

            used[location] = false;
            permutation[facility] = -1;
            yield frame(
                `Backtrack: unassign ${labels[facility]} from location ${location}.`,
                6,
                current,
                new Map([[facility, "highlight"]]),
                { assigned: facility },
            );
        }
    };

    yield* search(0, 0);

    yield frame(
        `Done: the minimum-cost placement is ${bestPermutation.join(",")} with cost ${best}.`,
        7,
        best,
        new Map(bestPermutation.map((_, index) => [index, "sorted" as EntityState])),
        { assigned: n, optimal: bestPermutation.join(",") },
    );
}

/** The QAP module, registered with the engine. */
const module: AlgorithmModule = {
    id: "quadratic-assignment-exact",
    name: "Quadratic Assignment (Exact)",
    category: "flow",
    complexity: { time: "O(n! * n^2)", space: "O(n^2)" },
    defaultInput: {
        a: [
            [0, 2, 3, 1],
            [2, 0, 1, 4],
            [3, 1, 0, 2],
            [1, 4, 2, 0],
        ],
        b: [
            [0, 1, 2, 3],
            [1, 0, 2, 1],
            [2, 2, 0, 1],
            [3, 1, 1, 0],
        ],
        labels: ["f0", "f1", "f2", "f3"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given flow matrix A and distance matrix B, start with no facilities assigned",
        "assign the next facility i to an unused location l",
        "add A[i][j]*B[l][pi(j)] + A[j][i]*B[pi(j)][l] for every assigned j",
        "compute a lower bound: current cost plus each unassigned facility's cheapest completion",
        "prune the branch when its bound is not better than the best complete assignment",
        "at a complete assignment, record the permutation and its cost",
        "backtrack: unassign the facility and try the next location",
        "done: report the minimum-cost assignment",
    ],
    education: {
        intuition:
            "Placement problems couple decisions: where one machine goes changes the cost of placing the next one. QAP models that with two matrices, traffic between facilities and distance between locations, and asks for the permutation minimizing total traffic times distance. Branch and bound assigns facilities one at a time, charging finished interactions immediately and using a cheap optimistic estimate of the rest to skip hopeless branches.",
        invariants: [
            "The current permutation is a partial injection from facilities to locations.",
            "The current cost equals every interaction between assigned facilities.",
            "The bound of a partial assignment never exceeds the cost of any completion of it.",
        ],
        correctness:
            "When a facility is placed, every interaction between it and an earlier facility is added exactly once, so the running cost is exact for the assigned set. The bound relaxes the remaining decisions independently, giving each unassigned facility its cheapest free location and ignoring interactions between two unassigned facilities, which are non-negative. Hence the bound is optimistic, and pruning a branch whose bound is at least the incumbent cannot remove an optimal completion. Every permutation is eventually enumerated unless pruned, so the best recorded cost is the minimum.",
        complexityRationale:
            "There are n! permutations, and evaluating one costs O(n^2), so the worst case is O(n! * n^2). The bound costs O(n^3) per node in this direct version, but it prunes enough on small instances to make the search practical. Matrices take O(n^2) space and the recursion stack O(n).",
        uses: [
            "Facility layout and manufacturing cell design",
            "Keyboard and chip component placement",
            "Cross-checking heuristics when exact answers are needed on small inputs",
        ],
        references: [
            "R. E. Burkard, E. Cela, P. M. Pardalos, and L. S. Pitsoulis, The Quadratic Assignment Problem, Handbook of Combinatorial Optimization, 1998",
            "P. M. Pardalos and J. B. Rosen, Combinatorial Optimization, on assignment relaxations for QAP",
            "S. Sahni and T. Gonzalez, P-Complete Approximation Problems, Journal of the ACM 1976 (QAP contains TSP)",
        ],
        workedExample:
            "With the default matrices, the identity placement 0,1,2,3 costs 38, the placement 0,2,1,3 costs 36, and 2,0,1,3 is the worst at 52. The optimum is 36, reached by four different placements. The branch-and-bound tree tries f0 at location 0 first and prunes a branch as soon as its optimistic completion reaches the incumbent 36. The test compares the final cost with a brute-force enumeration of all 24 placements.",
    },
};

export default module;
