/**
 * two-city-scheduling.ts – Two City Scheduling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A company must fly 2n workers to two cities, exactly n to each city. Sending
 * worker i to city A costs a[i] and to city B costs b[i]. Find the cheapest
 * plan.
 *
 * Sort the workers by the difference a[i] - b[i], smallest first, and send the
 * first n to A and the rest to B. A worker with a very negative difference is
 * much cheaper in A, so A should get them; the workers where B is much
 * cheaper drift to the end of the order and land in B. Any other split would
 * swap two workers across the boundary and pay at least as much.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting the workers by cost difference
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show each worker's difference a - b.
 *   - The first half, sent to city A, is PINK (highlight).
 *   - The second half, sent to city B, is PURPLE (visited).
 *   - The final frame is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Exactly half the workers go to each city, so an odd number of workers
 *     is truncated to the largest even prefix.
 *   - Ties in the difference can be broken arbitrarily without changing the
 *     total.
 *   - With no workers the answer is zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Worker {
    index: number;
    toA: number;
    toB: number;
}

interface SchedulingInput {
    costs: number[][];
}

const DEFAULT_INPUT: SchedulingInput = {
    costs: [
        [10, 20],
        [30, 200],
        [400, 50],
        [30, 20],
    ],
};

function readInput(input: unknown): Worker[] {
    const source =
        input &&
        typeof input === "object" &&
        Array.isArray((input as Partial<SchedulingInput>).costs)
            ? ((input as SchedulingInput).costs as unknown[])
            : DEFAULT_INPUT.costs;
    const workers: Worker[] = [];
    source.forEach((pair) => {
        if (Array.isArray(pair) && pair.length >= 2) {
            const toA = pair[0];
            const toB = pair[1];
            if (
                typeof toA === "number" &&
                Number.isFinite(toA) &&
                typeof toB === "number" &&
                Number.isFinite(toB)
            ) {
                workers.push({ index: workers.length, toA, toB });
            }
        }
    });
    const usable = workers.length - (workers.length % 2);
    return workers.slice(0, usable);
}

function makeBars(workers: Worker[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return workers.map((worker, index) => ({
        id: `worker-${worker.index}`,
        type: "bar" as const,
        label: String(worker.toA - worker.toB),
        value: worker.toA - worker.toB,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { toA: worker.toA, toB: worker.toB },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const workers = readInput(input);
    const half = workers.length / 2;
    let total = 0;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        entities: Worker[],
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(entities, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { half, total },
    });

    yield frame(
        `Start with ${workers.length} worker(s); each bar will show the difference cost(A) - cost(B).`,
        0,
        workers,
    );
    step += 1;

    yield frame(
        `Differences: [${workers.map((worker) => worker.toA - worker.toB).join(", ")}].`,
        1,
        workers,
    );
    step += 1;

    const sorted = [...workers].sort(
        (a, b) => a.toA - a.toB - (b.toA - b.toB) || a.index - b.index,
    );
    yield frame(
        `Sorted by difference, smallest first: [${sorted.map((worker) => worker.toA - worker.toB).join(", ")}].`,
        2,
        sorted,
    );
    step += 1;

    yield frame(
        `Send the first ${half} worker(s) to city A.`,
        3,
        sorted,
        new Map<number, EntityState>(
            sorted.slice(0, half).map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
    );
    step += 1;

    yield frame(
        `Send the remaining ${half} worker(s) to city B.`,
        4,
        sorted,
        new Map<number, EntityState>([
            ...sorted
                .slice(0, half)
                .map((_, index) => [index, "highlight"] as [number, EntityState]),
            ...sorted
                .slice(half)
                .map((_, offset) => [half + offset, "visited"] as [number, EntityState]),
        ]),
    );
    step += 1;

    total =
        sorted.slice(0, half).reduce((sum, worker) => sum + worker.toA, 0) +
        sorted.slice(half).reduce((sum, worker) => sum + worker.toB, 0);
    yield frame(
        `Total cost: ${total}.`,
        5,
        sorted,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "comparing"] as [number, EntityState]),
        ),
    );
    step += 1;

    yield frame(
        `Done: the minimum total cost is ${total}.`,
        6,
        sorted,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "two-city-scheduling",
    name: "Two City Scheduling",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with each worker's cost to city A and city B",
        "compute the difference costA - costB for every worker",
        "sort the workers by that difference, smallest first",
        "send the first half to city A",
        "send the remaining half to city B",
        "total the chosen costs",
        "done: the total is the minimum",
    ],
    education: {
        intuition:
            "Compare each worker against themselves: how much more does city A cost than city B? A very negative difference means city A is a bargain for that worker, while a large positive one means B is. Sorting by this single number lines the workers up from most A-friendly to most B-friendly, and the only question left is where to cut the line. Since exactly half must go to each city, the cut is forced at the midpoint.",
        invariants: [
            "The sorted order is by the difference costA - costB.",
            "Exactly half of the workers are assigned to each city.",
            "The total is recomputed from the final assignment, not accumulated incrementally.",
        ],
        correctness:
            "Suppose an assignment sends worker i to B and worker j to A while i comes before j in sorted order, so (a[i] - b[i]) ≤ (a[j] - b[j]). Swapping their cities changes the total by (a[i] + b[j]) - (b[i] + a[j]) = (a[i] - b[i]) - (a[j] - b[j]) ≤ 0. So the swap never increases the cost, and repeatedly removing such inversions reaches the sorted split without paying more. Hence the sorted split is optimal.",
        complexityRationale:
            "Computing the differences is O(n) and sorting is O(n log n). The rest is a linear sum over the two halves. The sorted copy of the workers costs O(n) space.",
        uses: [
            "Assigning people or machines to two sites with a quota per site",
            "Choosing between two suppliers when each order must be split evenly",
            "A compact example of an exchange argument",
        ],
        references: [
            "LeetCode 1029, Two City Scheduling",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16",
        ],
        workedExample:
            "For costs [10, 20], [30, 200], [400, 50], [30, 20], the differences are -10, -170, 350, 10. Sorted: -170, -10, 10, 350. The first two go to A for 30 + 10 = 40, the last two to B for 20 + 50 = 70, for a total of 110.",
    },
};

export default module;
