/**
 * driftsort.ts – Driftsort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Driftsort is a stable hybrid of bottom-up mergesort and top-down quicksort.
 * It scans the input into logical runs, reversing strictly descending ones.
 * Runs are either already sorted or deliberately left unsorted. Merging two
 * runs is logical at first: two unsorted runs are simply concatenated, and a
 * sorted run next to an unsorted one triggers a stable quicksort of the
 * unsorted part before a physical merge. This lets long natural runs and
 * low-cardinality data both pay off, unlike Timsort (which eagerly sorts every
 * short run) or plain quicksort (which ignores runs).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case, O(n) on fully ordered input
 *   Space: O(n) auxiliary for stable partitioning and merging
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A detected run is PINK (highlight); descending runs flash RED.
 *   - An active merge is YELLOW (comparing).
 *   - A range finished by stable quicksort turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: equal keys keep their relative order.
 *   - Adaptive to existing ascending and descending runs.
 *   - The lazy-run idea is the distinguishing feature: do not sort a run until
 *     a merge actually needs it sorted.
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

function insertionSort(a: number[], lo: number, hi: number): void {
    for (let i = lo + 1; i < hi; i += 1) {
        const value = a[i] as number;
        let j = i - 1;
        while (j >= lo && (a[j] as number) > value) {
            a[j + 1] = a[j] as number;
            j -= 1;
        }
        a[j + 1] = value;
    }
}

function stablePartition(a: number[], lo: number, hi: number, pivot: number): [number, number] {
    const less: number[] = [];
    const equal: number[] = [];
    const greater: number[] = [];
    for (let i = lo; i < hi; i += 1) {
        const value = a[i] as number;
        if (value < pivot) less.push(value);
        else if (value > pivot) greater.push(value);
        else equal.push(value);
    }
    let write = lo;
    for (const value of less) a[write++] = value;
    const equalStart = write;
    for (const value of equal) a[write++] = value;
    const equalEnd = write;
    for (const value of greater) a[write++] = value;
    return [equalStart, equalEnd];
}

function medianOfThree(a: number[], lo: number, hi: number): number {
    const mid = (lo + hi) >> 1;
    const x = a[lo] as number;
    const y = a[mid] as number;
    const z = a[hi - 1] as number;
    if (x < y) {
        if (y < z) return y;
        return x < z ? z : x;
    }
    if (x < z) return x;
    return y < z ? z : y;
}

function stableQuickSort(a: number[], lo: number, hi: number): void {
    if (hi - lo <= 8) {
        insertionSort(a, lo, hi);
        return;
    }
    const pivot = medianOfThree(a, lo, hi);
    const [equalStart, equalEnd] = stablePartition(a, lo, hi, pivot);
    if (equalStart === lo && equalEnd === hi) return;
    stableQuickSort(a, lo, equalStart);
    stableQuickSort(a, equalEnd, hi);
}

function merge(a: number[], lo: number, mid: number, hi: number): void {
    const left = a.slice(lo, mid);
    const right = a.slice(mid, hi);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
        if ((left[i] as number) <= (right[j] as number)) a[k++] = left[i++] as number;
        else a[k++] = right[j++] as number;
    }
    while (i < left.length) a[k++] = left[i++] as number;
    while (j < right.length) a[k++] = right[j++] as number;
}

interface DriftRun {
    start: number;
    end: number;
    sorted: boolean;
}

function findRuns(a: number[]): DriftRun[] {
    const n = a.length;
    const threshold = Math.max(2, Math.floor(Math.sqrt(Math.max(1, n))));
    const runs: DriftRun[] = [];
    let start = 0;
    while (start < n) {
        let end = start + 1;
        if (end < n && (a[end] as number) < (a[start] as number)) {
            while (end < n && (a[end] as number) < (a[end - 1] as number)) end += 1;
            for (let i = start, j = end - 1; i < j; i += 1, j -= 1) {
                const t = a[i] as number;
                a[i] = a[j] as number;
                a[j] = t;
            }
        } else {
            while (end < n && (a[end] as number) >= (a[end - 1] as number)) end += 1;
        }
        runs.push({ start, end, sorted: end - start >= threshold });
        start = end;
    }
    return runs;
}

/** Reference implementation used by the tests. */
export function driftSortValues(values: number[]): number[] {
    const a = [...values];
    if (a.length < 2) return a;
    const runs = findRuns(a);
    while (runs.length > 1) {
        const left = runs.shift() as DriftRun;
        const right = runs.shift() as DriftRun;
        if (!left.sorted && !right.sorted) {
            runs.unshift({ start: left.start, end: right.end, sorted: false });
            continue;
        }
        if (!left.sorted) stableQuickSort(a, left.start, left.end);
        if (!right.sorted) stableQuickSort(a, right.start, right.end);
        merge(a, left.start, right.start, right.end);
        runs.unshift({ start: left.start, end: right.end, sorted: true });
    }
    const last = runs[0];
    if (last && !last.sorted) stableQuickSort(a, last.start, last.end);
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input)
        ? [...(input as number[])]
        : [9, 8, 7, 2, 5, 1, 6, 3, 4, 11, 10, 12];
    let step = 0;
    let comparisons = 0;
    let merges = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, merges, runs: 0, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Driftsort scans for natural runs before deciding what to sort.", 0);

    const hadDescending = arr.some(
        (value, index) => index > 0 && value < (arr[index - 1] as number),
    );
    const runs = findRuns(arr);
    for (const run of runs) {
        const states = new Map<number, EntityState>();
        for (let i = run.start; i < run.end; i += 1)
            states.set(i, run.sorted ? "sorted" : "highlight");
        yield emit(
            states,
            `Logical run [${run.start}, ${run.end}) is ${run.sorted ? "sorted" : "unsorted"}; short runs stay lazy.`,
            2,
            { runStart: run.start, runEnd: run.end, sortedRun: run.sorted },
        );
    }
    if (hadDescending) {
        yield emit(new Map(), "Descending stretches were reversed during the scan.", 1);
    }

    const mergeOne = function* (
        left: DriftRun,
        right: DriftRun,
    ): Generator<VisualFrame, DriftRun, unknown> {
        const mergeStates = new Map<number, EntityState>();
        for (let i = left.start; i < left.end; i += 1) mergeStates.set(i, "comparing");
        for (let i = right.start; i < right.end; i += 1) mergeStates.set(i, "highlight");
        yield emit(
            mergeStates,
            `Logical merge [${left.start}, ${left.end}) with [${right.start}, ${right.end}).`,
            3,
            { leftStart: left.start, rightStart: right.start },
        );

        if (!left.sorted && !right.sorted) {
            yield emit(mergeStates, "Both runs are unsorted: concatenate and defer the work.", 3, {
                leftStart: left.start,
                rightStart: right.start,
            });
            return { start: left.start, end: right.end, sorted: false };
        }

        if (!left.sorted) {
            const before = [...arr];
            stableQuickSort(arr, left.start, left.end);
            for (let i = left.start; i < left.end; i += 1) {
                for (let j = left.start; j < i; j += 1) {
                    if ((before[j - left.start] as number) > (before[i - left.start] as number))
                        comparisons += 1;
                }
            }
            yield emit(
                new Map<number, EntityState>(
                    Array.from(
                        { length: left.end - left.start },
                        (_, i) => [left.start + i, "sorted"] as [number, EntityState],
                    ),
                ),
                `Stable quicksort finishes the unsorted left run [${left.start}, ${left.end}).`,
                5,
                { leftStart: left.start },
            );
        }
        if (!right.sorted) {
            const before = [...arr];
            stableQuickSort(arr, right.start, right.end);
            for (let i = right.start; i < right.end; i += 1) {
                for (let j = right.start; j < i; j += 1) {
                    if ((before[j - right.start] as number) > (before[i - right.start] as number))
                        comparisons += 1;
                }
            }
            yield emit(
                new Map<number, EntityState>(
                    Array.from(
                        { length: right.end - right.start },
                        (_, i) => [right.start + i, "sorted"] as [number, EntityState],
                    ),
                ),
                `Stable quicksort finishes the unsorted right run [${right.start}, ${right.end}).`,
                5,
                { rightStart: right.start },
            );
        }

        merge(arr, left.start, right.start, right.end);
        merges += 1;
        const merged = new Map<number, EntityState>();
        for (let i = left.start; i < right.end; i += 1) merged.set(i, "sorted");
        yield emit(
            merged,
            `Physically merged into one sorted run [${left.start}, ${right.end}).`,
            4,
            {
                leftStart: left.start,
                rightStart: right.start,
            },
        );
        return { start: left.start, end: right.end, sorted: true };
    };

    while (runs.length > 1) {
        const left = runs.shift() as DriftRun;
        const right = runs.shift() as DriftRun;
        runs.unshift(yield* mergeOne(left, right));
    }

    const last = runs[0];
    if (last) {
        yield emit(
            new Map<number, EntityState>(
                Array.from(
                    { length: last.end - last.start },
                    (_, i) =>
                        [last.start + i, last.sorted ? "sorted" : "highlight"] as [
                            number,
                            EntityState,
                        ],
                ),
            ),
            "Merge stack collapsed to one logical run.",
            6,
            { runStart: last.start, runEnd: last.end },
        );
        if (!last.sorted) {
            stableQuickSort(arr, last.start, last.end);
            yield emit(
                new Map<number, EntityState>(
                    Array.from(
                        { length: last.end - last.start },
                        (_, i) => [last.start + i, "sorted"] as [number, EntityState],
                    ),
                ),
                "The last lazy run had to be sorted before completion.",
                5,
                { runStart: last.start },
            );
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < arr.length; i += 1) finalStates.set(i, "sorted");
    yield emit(finalStates, `Done: ${arr.join(", ")}.`, 7);
}

const module: AlgorithmModule = {
    id: "driftsort",
    name: "Driftsort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: [9, 8, 7, 2, 5, 1, 6, 3, 4, 11, 10, 12],
    visualType: "array",
    run,
    pseudocode: [
        "scan the input for ascending or strictly descending runs",
        "reverse a descending run so it becomes ascending",
        "classify each run as sorted or unsorted (short runs stay lazy)",
        "logically merge adjacent runs and track merge depth",
        "if either run is sorted: physically merge the two ranges",
        "if a run is still unsorted: stable-quicksort it first",
        "when the merge stack collapses: finish the last run",
        "done: one sorted run covers the array",
    ],
    education: {
        intuition:
            "A run that already exists should not be sorted again. Driftsort labels each natural run as sorted or unsorted, then merges lazily: unsorted runs are concatenated until a sorted neighbor forces a real merge, at which point the unsorted part is finished with stable quicksort. The result adapts to ordered data and to data with many equal keys.",
        invariants: [
            "The runs always tile the array with no gaps or overlaps.",
            "Every run marked sorted really is nondecreasing.",
            "A physical merge combines two adjacent sorted runs into one sorted run.",
        ],
        correctness:
            "Reversing a strictly descending run makes it nondecreasing. Logical concatenation only changes the bookkeeping, not the values. Before every physical merge both sides are sorted, so the stable merge is correct. When one run remains, it either is sorted or is finished by quicksort, which is correct on any input.",
        complexityRationale:
            "Each element is compared a constant number of times while scanning. Stable quicksort is O(m log m) on a lazy run of length m, and merges are linear; the merge tree has O(log n) levels, giving O(n log n) worst case. Ordered input needs only the scan and one merge, O(n). The scratch buffers for partitioning and merging are O(n).",
        uses: [
            "General-purpose stable sorting in a standard library",
            "Data with long pre-sorted or reverse-sorted stretches",
            "Low-cardinality inputs where equal keys are common",
        ],
        references: [
            "Peters and Bergdoll, Driftsort, Rust standard library design notes, 2024",
            "Powersort, Munro and Wild, 2018 (merge-tree heuristic)",
            "CLRS, Introduction to Algorithms, Chapters 2 and 7",
        ],
        workedExample:
            "For [9, 8, 7, 2, 5, 1, 6, 3, 4], the first run 9,8,7 is reversed to 7,8,9 and marked sorted. The following runs are short and stay unsorted. Merging a sorted and an unsorted run stable-quicksorts the unsorted part, then merges, and the remaining lazy runs follow the same pattern.",
    },
};

export default module;
