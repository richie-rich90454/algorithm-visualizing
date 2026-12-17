/**
 * minimum-cost-to-hire-k-workers.ts – Minimum Cost to Hire K Workers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hire exactly k workers from a pool. Worker i demands at least wage[i] in
 * total and produces quality[i] units. Every hired worker must be paid the
 * same amount per unit of quality, and nobody may be paid less than their
 * wage. Minimize the total payroll.
 *
 * If the common rate is r, worker i can be hired only when r × quality[i] ≥
 * wage[i], that is r ≥ wage[i] / quality[i]. For a group whose captain has the
 * largest ratio, the cheapest rate is exactly the captain's ratio, so the
 * payroll is ratio × (sum of the group's qualities). Sorting by ratio and
 * keeping the k - 1 smallest qualities in a max-heap gives the best group for
 * every possible captain in one sweep.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n log k) – sort by ratio, then heap updates
 *   Space: O(n + k) – the sorted workers and the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show worker quality in ratio order.
 *   - Workers currently in the heap are PINK (highlight).
 *   - The captain under test is YELLOW (comparing).
 *   - The final worker set is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - k is clamped to the number of workers, so a group always exists.
 *   - The heap keeps the k - 1 smallest qualities, because a larger quality
 *     only raises the payroll for the same rate.
 *   - Ties in ratio are broken by input order for reproducibility.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HireInput {
    quality: number[];
    wage: number[];
    k: number;
}

interface Candidate {
    index: number;
    quality: number;
    wage: number;
    ratio: number;
}

const DEFAULT_INPUT: HireInput = {
    quality: [10, 20, 5],
    wage: [70, 50, 30],
    k: 2,
};

function readInput(input: unknown): HireInput {
    if (input && typeof input === "object") {
        const candidate = input as Partial<HireInput>;
        if (Array.isArray(candidate.quality) && Array.isArray(candidate.wage)) {
            const quality = candidate.quality.filter(
                (value): value is number =>
                    typeof value === "number" && Number.isFinite(value) && value > 0,
            );
            const wage = candidate.wage.filter(
                (value): value is number =>
                    typeof value === "number" && Number.isFinite(value) && value >= 0,
            );
            const size = Math.min(quality.length, wage.length);
            const k =
                typeof candidate.k === "number" && Number.isFinite(candidate.k)
                    ? Math.max(1, Math.min(size, Math.floor(candidate.k)))
                    : Math.min(DEFAULT_INPUT.k, size);
            if (size > 0) {
                return { quality: quality.slice(0, size), wage: wage.slice(0, size), k };
            }
        }
    }
    return {
        quality: [...DEFAULT_INPUT.quality],
        wage: [...DEFAULT_INPUT.wage],
        k: DEFAULT_INPUT.k,
    };
}

function heapPush(heap: number[], value: number): void {
    heap.push(value);
    let index = heap.length - 1;
    while (index > 0) {
        const parent = (index - 1) >> 1;
        if ((heap[parent] ?? 0) >= (heap[index] ?? 0)) {
            break;
        }
        const swap = heap[parent] ?? 0;
        heap[parent] = heap[index] ?? 0;
        heap[index] = swap;
        index = parent;
    }
}

function heapPop(heap: number[]): number {
    const top = heap[0] ?? 0;
    const last = heap.pop() ?? 0;
    if (heap.length > 0) {
        heap[0] = last;
        let index = 0;
        for (;;) {
            const left = 2 * index + 1;
            const right = 2 * index + 2;
            let largest = index;
            if (left < heap.length && (heap[left] ?? 0) > (heap[largest] ?? 0)) {
                largest = left;
            }
            if (right < heap.length && (heap[right] ?? 0) > (heap[largest] ?? 0)) {
                largest = right;
            }
            if (largest === index) {
                break;
            }
            const swap = heap[index] ?? 0;
            heap[index] = heap[largest] ?? 0;
            heap[largest] = swap;
            index = largest;
        }
    }
    return top;
}

function makeBars(
    workers: Candidate[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return workers.map((worker, index) => ({
        id: `worker-${worker.index}`,
        type: "bar" as const,
        label: String(worker.quality),
        value: worker.quality,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { wage: worker.wage, ratio: Number(worker.ratio.toFixed(3)) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { quality, wage, k } = readInput(input);
    const workers: Candidate[] = quality.map((value, index) => ({
        index,
        quality: value,
        wage: wage[index] ?? 0,
        ratio: (wage[index] ?? 0) / value,
    }));
    const sorted = [...workers].sort((a, b) => a.ratio - b.ratio || a.index - b.index);

    const heap: number[] = [];
    let selectedSum = 0;
    let best = -1;

    let step = 0;
    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | null> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(sorted, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            k,
            heapSize: heap.length,
            selectedSum,
            best,
            ...extra,
        },
    });

    yield frame(`Start with ${workers.length} worker(s) and k = ${k}.`, 0);
    step += 1;

    yield frame(
        `Pay ratio wage / quality: [${workers.map((worker) => worker.ratio.toFixed(2)).join(", ")}].`,
        1,
    );
    step += 1;

    yield frame(
        `Sorted by ratio: [${sorted.map((worker) => worker.ratio.toFixed(2)).join(", ")}].`,
        2,
    );
    step += 1;

    for (let position = 0; position < sorted.length; position += 1) {
        const worker = sorted[position] as Candidate;
        const heapStates = new Map<number, EntityState>();
        sorted.forEach((candidate, index) => {
            if (heap.includes(candidate.quality)) {
                heapStates.set(index, "highlight");
            }
        });
        heapStates.set(position, "comparing");
        yield frame(
            `Captain ${worker.index} at ratio ${worker.ratio.toFixed(2)}; the heap holds ${heap.length} quality value(s) summing to ${selectedSum}.`,
            3,
            heapStates,
        );
        step += 1;

        if (heap.length === k - 1) {
            const candidateCost = worker.ratio * (selectedSum + worker.quality);
            if (best < 0 || candidateCost < best) {
                best = candidateCost;
            }
            yield frame(
                `Candidate payroll: ${worker.ratio.toFixed(2)} × (${selectedSum} + ${worker.quality}) = ${candidateCost.toFixed(2)}; best is ${best.toFixed(2)}.`,
                4,
                new Map<number, EntityState>([[position, "comparing"]]),
                { candidate: Number(candidateCost.toFixed(2)) },
            );
            step += 1;
        }

        heapPush(heap, worker.quality);
        selectedSum += worker.quality;
        if (heap.length > k - 1) {
            const removed = heapPop(heap);
            selectedSum -= removed;
            yield frame(
                `Push ${worker.quality} and drop the largest ${removed}; heap sum is now ${selectedSum}.`,
                5,
                new Map<number, EntityState>([[position, "swapped"]]),
            );
        } else {
            yield frame(
                `Push ${worker.quality}; heap sum is now ${selectedSum}.`,
                5,
                new Map<number, EntityState>([[position, "swapped"]]),
            );
        }
        step += 1;
    }

    yield frame(
        `Done: the minimum payroll is ${best.toFixed(2)}.`,
        6,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        { answer: best },
    );
}

const module: AlgorithmModule = {
    id: "minimum-cost-to-hire-k-workers",
    name: "Minimum Cost to Hire K Workers",
    category: "sorting",
    complexity: { time: "O(n log n + n log k)", space: "O(n + k)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with each worker's quality and expected wage",
        "compute the pay ratio wage / quality for every worker",
        "sort the workers by ratio, smallest first",
        "keep the k-1 smallest qualities seen so far in a max-heap",
        "for each worker as captain: cost ← ratio × (heap sum + captain quality)",
        "push the captain's quality and drop the largest if the heap is full",
        "done: the smallest candidate cost is the answer",
    ],
    education: {
        intuition:
            "Every hired worker is paid the same rate per quality unit, and nobody accepts less than their wage. So if the rate is r, worker i is willing only when r ≥ wage[i] / quality[i]. The worker with the largest ratio in the group therefore sets the rate. Once that captain is fixed, the payroll is rate times the group's total quality, and the best group uses the k - 1 smallest qualities available.",
        invariants: [
            "The heap holds at most k - 1 qualities, and they are the smallest seen so far.",
            "selectedSum is the sum of the qualities in the heap.",
            "For each captain, best is the smallest payroll found over all earlier captains.",
        ],
        correctness:
            "Fix the captain, the worker with the maximum ratio in a group of k. The common rate must be at least the captain's ratio, and paying exactly that ratio satisfies every other member because their ratios are no larger. For that rate the payroll is rate × (sum of qualities), which is minimized by taking the captain plus the k - 1 smallest qualities among the workers processed so far. The sweep tests every worker as captain exactly once, so the minimum over all candidates is the global optimum.",
        complexityRationale:
            "Computing ratios is O(n) and sorting is O(n log n). Each worker causes one heap push and at most one pop, each O(log k), so the sweep is O(n log k). The sorted array is O(n) and the heap is O(k).",
        uses: [
            "Budgeting a team where pay scales with productivity",
            "Procurement with a common unit price and per-supplier minimums",
            "Any selection problem with a bottleneck ratio and a size constraint",
        ],
        references: [
            "LeetCode 857, Minimum Cost to Hire K Workers",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 6 (heaps)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "For qualities [10, 20, 5], wages [70, 50, 30], and k = 2, the ratios are 7.0, 2.5, and 6.0. In ratio order: worker 1 (20, 2.5), worker 2 (5, 6.0), worker 0 (10, 7.0). The first has no partner yet. With captain 2 the heap holds 20, so the cost is 6.0 × 25 = 150. With captain 0 the heap keeps the smaller 5 and 10, so the cost is 7.0 × 15 = 105. The minimum is 105.",
    },
};

export default module;
