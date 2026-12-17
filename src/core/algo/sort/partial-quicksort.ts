/**
 * partial-quicksort.ts – Partial Quicksort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Partial quicksort orders only the k smallest elements of an array. It first
 * runs quickselect to place the k-th smallest value at index k-1, so every
 * element before it is no larger and every element after it is no smaller.
 * Only then does it quicksort the prefix [0..k-1]. The suffix is left in
 * whatever order the partitions produced, which is the point: the work is
 * proportional to k plus the selection cost instead of the whole array.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + k log k) expected – quickselect plus a prefix quicksort
 *   Space: O(log n) expected recursion depth, in place
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pivot is PINK (pivot).
 *   - The active range is IDLE; discarded ranges turn GRAY (visited).
 *   - The fixed k-th position is YELLOW (comparing).
 *   - The ordered prefix turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For 0 ≤ k ≤ n the first k entries equal the first k of a full sort.
 *   - Every entry in the prefix is ≤ every entry in the suffix.
 *   - k = 0 does no work; k = n degenerates to ordinary quicksort.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function swap(arr: number[], a: number, b: number): void {
    const tmp = arr[a] as number;
    arr[a] = arr[b] as number;
    arr[b] = tmp;
}

/** Lomuto partition of arr[lo..hi] around arr[hi]; returns the pivot index. */
function partition(arr: number[], lo: number, hi: number): number {
    const pivot = arr[hi] as number;
    let i = lo - 1;
    for (let j = lo; j < hi; j += 1) {
        if ((arr[j] as number) <= pivot) {
            i += 1;
            swap(arr, i, j);
        }
    }
    swap(arr, i + 1, hi);
    return i + 1;
}

function quickSortRange(arr: number[], lo: number, hi: number): void {
    if (lo >= hi) return;
    const p = partition(arr, lo, hi);
    quickSortRange(arr, lo, p - 1);
    quickSortRange(arr, p + 1, hi);
}

/** Pure reference: sort the first k values and leave the rest partitioned. */
export function partialQuickSortValues(values: number[], k: number): number[] {
    const arr = [...values];
    const n = arr.length;
    const kk = Math.max(0, Math.min(k, n));
    if (kk === 0) return arr;
    if (kk >= n) {
        arr.sort((a, b) => a - b);
        return arr;
    }
    let lo = 0;
    let hi = n - 1;
    const target = kk - 1;
    while (lo < hi) {
        const p = partition(arr, lo, hi);
        if (p === target) break;
        if (p < target) lo = p + 1;
        else hi = p - 1;
    }
    quickSortRange(arr, 0, kk - 1);
    return arr;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = Array.isArray(input)
        ? { values: input as number[], k: 5 }
        : ((input as { values?: number[]; k?: number } | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [7, 2, 5, 1, 8, 3, 6, 4];
    const n = arr.length;
    const k = Math.max(0, Math.min(typeof task.k === "number" ? task.k : 5, n));
    let step = 0;
    let partitions = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { k, partitions, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), `Start: order the ${k} smallest of ${n} values.`, 0);

    if (k >= n) {
        yield emit(new Map(), "k covers the whole array, so this is an ordinary quicksort.", 1, {
            full: 1,
        });
        const stack: Array<[number, number]> = n > 1 ? [[0, n - 1]] : [];
        while (stack.length > 0) {
            const [lo, hi] = stack.pop() as [number, number];
            if (lo >= hi) continue;
            const p = partition(arr, lo, hi);
            partitions += 1;
            yield emit(
                new Map([[p, "pivot"]]),
                `Partition [${lo}..${hi}] around ${arr[p]}; pivot lands at ${p}.`,
                1,
                { lo, hi, p },
            );
            stack.push([p + 1, hi], [lo, p - 1]);
        }
        yield emit(
            new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
            "Fully sorted.",
            6,
        );
        return;
    }

    yield emit(new Map(), `k = ${k} < n: select the k-th smallest first.`, 1);

    let lo = 0;
    let hi = n - 1;
    const target = k - 1;
    while (lo < hi) {
        const p = partition(arr, lo, hi);
        partitions += 1;
        const rangeStates = new Map<number, EntityState>();
        for (let i = 0; i < lo; i += 1) rangeStates.set(i, "visited");
        for (let i = hi + 1; i < n; i += 1) rangeStates.set(i, "visited");
        rangeStates.set(p, "pivot");
        yield emit(
            rangeStates,
            `Partition [${lo}..${hi}] around ${arr[p]}; pivot lands at ${p}.`,
            2,
            { lo, hi, p },
        );

        if (p === target) break;
        if (p < target) {
            yield emit(rangeStates, `Pivot ${p} is left of ${target}: keep the right side.`, 4, {
                lo,
                hi,
                p,
            });
            lo = p + 1;
        } else {
            yield emit(rangeStates, `Pivot ${p} is right of ${target}: keep the left side.`, 4, {
                lo,
                hi,
                p,
            });
            hi = p - 1;
        }
    }

    yield emit(new Map([[target, "comparing"]]), `The k-th smallest sits at index ${target}.`, 3, {
        target,
    });

    const stack: Array<[number, number]> = k > 1 ? [[0, k - 1]] : [];
    while (stack.length > 0) {
        const [left, right] = stack.pop() as [number, number];
        if (left >= right) continue;
        const p = partition(arr, left, right);
        partitions += 1;
        yield emit(new Map([[p, "pivot"]]), `Order the prefix: pivot ${arr[p]} lands at ${p}.`, 5, {
            lo: left,
            hi: right,
            p,
        });
        stack.push([p + 1, right], [left, p - 1]);
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < k; i += 1) done.set(i, "sorted");
    yield emit(done, `First ${k} values ordered; the rest are all at least as large.`, 6);
}

const module: AlgorithmModule = {
    id: "partial-quicksort",
    name: "Partial Quicksort",
    category: "sorting",
    complexity: { time: "O(n + k log k) expected", space: "O(log n)" },
    defaultInput: { values: [7, 2, 5, 1, 8, 3, 6, 4], k: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "start: A and k, the number of smallest elements to order",
        "if k ≥ n: fully sort A and stop",
        "quickselect: partition A[lo..hi] around pivot A[hi]",
        "if the pivot index p = k-1: the k-th smallest is placed",
        "if p < k-1: continue on the right; else continue on the left",
        "quicksort A[0..k-1] to order the selected prefix",
        "done: A[0..k-1] is sorted and no larger than A[k..n-1]",
    ],
    education: {
        intuition:
            "Instead of sorting everything, place the k-th smallest exactly where a full sort would put it. That partition already separates the k smallest from the rest; sorting just the prefix finishes the job.",
        invariants: [
            "After each partition, values left of the pivot are no larger and values right are no smaller.",
            "During quickselect the k-th smallest always lies inside the live range.",
            "At the end, the prefix is sorted and every suffix value is at least as large.",
        ],
        correctness:
            "Quickselect terminates with the k-th smallest at index k-1, a property of Lomuto partitioning applied to the range containing that rank. The prefix therefore contains exactly the k smallest values as a multiset, and quicksorting it produces the same first k entries as a full sort. The suffix cannot contain anything smaller than the prefix maximum.",
        complexityRationale:
            "Expected quickselect work is O(n); sorting the k-element prefix costs O(k log k) expected. The algorithm is in place apart from recursion, with O(log n) expected stack depth.",
        uses: [
            "Reporting the top-k smallest values in order",
            "Ranking and percentile queries on large arrays",
            "Preprocessing before a bounded-size screen or report",
        ],
        references: [
            "Hoare, Algorithm 65: Find, Communications of the ACM, 1961",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (selection)",
        ],
        workedExample:
            "For [7, 2, 5, 1, 8, 3, 6, 4] with k = 5, quickselect places the fifth smallest (5) at index 4. Sorting the prefix yields [1, 2, 3, 4, 5], and every remaining value (8, 7, 6) is at least 5.",
    },
};

export default module;
