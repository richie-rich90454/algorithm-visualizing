/**
 * radix-select.ts – MSD Radix Select
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Radix select finds the k-th smallest nonnegative integer without comparing
 * elements directly. It looks at the most significant decimal digit first and
 * counts how many elements fall in each digit bucket. The bucket that contains
 * rank k becomes the new working range, the remaining rank is adjusted by the
 * counts of the earlier buckets, and the process repeats on the next digit.
 * After the last digit the range holds elements that share every digit, so any
 * of them is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d · n) – d digit passes, each scanning the current range
 *   Space: O(n) – the reordered working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The active digit position is reported in the caption.
 *   - Elements in the chosen bucket are YELLOW (comparing).
 *   - Other elements of the current range are PINK (highlight).
 *   - Elements outside the range are GREY (visited).
 *   - The final answer turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Comparison-free: it only reads digits.
 *   - Handles duplicates naturally.
 *   - The same idea in base 2 is the core of radix sorting and radix heaps.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function digitOf(value: number, place: number): number {
    return Math.floor(Math.max(0, value) / place) % 10;
}

/**
 * Pure MSD radix select: the k-th smallest nonnegative integer, or null.
 *
 * @param array The unsorted values (treated as nonnegative integers).
 * @param k One-based rank, clamped into [1, array.length].
 */
export function radixSelect(array: number[], k: number): number | null {
    if (array.length === 0) return null;
    const work = array.map((v) => Math.max(0, Math.floor(v)));
    const rank0 = Math.min(Math.max(1, Math.floor(k)), work.length) - 1;
    let lo = 0;
    let hi = work.length - 1;
    let rank = rank0;
    const maxValue = Math.max(...work, 0);
    let place = 1;
    while (place * 10 <= maxValue) place *= 10;

    while (lo < hi) {
        const counts = new Array<number>(10).fill(0);
        for (let i = lo; i <= hi; i += 1) {
            const d = digitOf(work[i] as number, place);
            counts[d] = (counts[d] as number) + 1;
        }
        let bucket = 0;
        let before = 0;
        for (; bucket < 10; bucket += 1) {
            const c = counts[bucket] as number;
            if (rank < before + c) break;
            before += c;
        }
        const buckets: number[][] = Array.from({ length: 10 }, () => []);
        for (let i = lo; i <= hi; i += 1) {
            const value = work[i] as number;
            (buckets[digitOf(value, place)] as number[]).push(value);
        }
        let write = lo;
        for (const list of buckets) for (const value of list) work[write++] = value;
        lo = lo + before;
        hi = lo + (counts[bucket] as number) - 1;
        rank -= before;
        if (place === 1) break;
        place = Math.floor(place / 10);
    }
    return work[lo] ?? null;
}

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; k?: number } | null) ?? {};
    const original = Array.isArray(task.array)
        ? (task.array as number[]).map((v) => Math.max(0, Math.floor(v)))
        : [170, 45, 75, 90, 802, 24, 2, 66];
    const work = [...original];
    const n = work.length;
    const k =
        typeof task.k === "number" && task.k >= 1
            ? Math.min(Math.floor(task.k), Math.max(n, 1))
            : 3;

    let step = 0;
    let passes = 0;

    yield {
        stepNumber: step,
        entities: makeBars(work),
        edges: [],
        description: `MSD radix select for the ${k}-th smallest among ${n} values – no element comparisons.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { k, passes, rank: k - 1 },
    };
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(work),
            edges: [],
            description: "Empty array – no k-th element exists.",
            codeLineNumber: 6,
            layout: "array",
            meta: { k, passes },
        };
        return;
    }

    let lo = 0;
    let hi = n - 1;
    let rank = k - 1;
    const maxValue = Math.max(...work, 0);
    let place = 1;
    while (place * 10 <= maxValue) place *= 10;

    while (lo < hi) {
        const counts = new Array<number>(10).fill(0);
        for (let i = lo; i <= hi; i += 1) {
            const d = digitOf(work[i] as number, place);
            counts[d] = (counts[d] as number) + 1;
        }
        let bucket = 0;
        let before = 0;
        for (; bucket < 10; bucket += 1) {
            const c = counts[bucket] as number;
            if (rank < before + c) break;
            before += c;
        }

        const states = new Map<number, EntityState>();
        for (let i = 0; i < n; i += 1) {
            if (i < lo || i > hi) states.set(i, "visited");
        }
        for (let i = lo; i <= hi; i += 1) {
            states.set(i, digitOf(work[i] as number, place) === bucket ? "comparing" : "highlight");
        }
        yield {
            stepNumber: step,
            entities: makeBars(work),
            edges: [],
            description: `Digit ${place}: counts per bucket ${counts.join(",")} over positions [${lo}..${hi}].`,
            codeLineNumber: 1,
            layout: "array",
            meta: { k, passes, place, lo, hi },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(work, states),
            edges: [],
            description: `Rank ${rank} lands in bucket ${bucket} (${counts[bucket]} element(s) in it).`,
            codeLineNumber: 2,
            layout: "array",
            meta: { k, passes, place, bucket, rank, lo, hi },
        };
        step += 1;

        const buckets: number[][] = Array.from({ length: 10 }, () => []);
        for (let i = lo; i <= hi; i += 1) {
            const value = work[i] as number;
            (buckets[digitOf(value, place)] as number[]).push(value);
        }
        let write = lo;
        for (const list of buckets) for (const value of list) work[write++] = value;
        lo = lo + before;
        hi = lo + (counts[bucket] as number) - 1;
        rank -= before;
        passes += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                work,
                new Map(
                    Array.from({ length: n }, (_, i) => [
                        i,
                        i >= lo && i <= hi
                            ? ("highlight" as EntityState)
                            : ("visited" as EntityState),
                    ]),
                ),
            ),
            edges: [],
            description: `Narrowed to positions [${lo}..${hi}] with local rank ${rank}; next digit below.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { k, passes, place, bucket, rank, lo, hi },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(work, new Map([[lo, "pivot" as EntityState]])),
            edges: [],
            description: `Rank within the bucket is now ${rank} after subtracting ${before} earlier element(s).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { k, passes, place, bucket, rank, lo, hi },
        };
        step += 1;

        if (place === 1) break;
        yield {
            stepNumber: step,
            entities: makeBars(work),
            edges: [],
            description: `Descending to the next digit ${Math.floor(place / 10)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { k, passes, place, lo, hi },
        };
        step += 1;
        place = Math.floor(place / 10);
    }

    yield {
        stepNumber: step,
        entities: makeBars(work, new Map([[lo, "sorted"]])),
        edges: [],
        description: `The ${k}-th smallest value is ${work[lo]} after ${passes} digit passes.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { k, passes, answer: work[lo] as number },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Sorting numbers by their digits lets you locate a rank without comparing values. Count how many numbers have each leading digit, jump straight to the bucket that must contain the k-th smallest, and recurse on the next digit inside that bucket.",
        invariants: [
            "Every element outside the working range is either entirely smaller or entirely larger than everything inside it.",
            "The rank is expressed relative to the working range, not the whole array.",
            "All elements in the working range share the already-processed leading digits.",
        ],
        correctness:
            "Within a digit position, elements with a smaller digit are all smaller than elements with a larger digit regardless of the remaining digits. The bucket containing the adjusted rank therefore contains the answer, and discarding the other buckets cannot lose it. After the last digit every element in the range is equal, so the rank points at the answer.",
        complexityRationale:
            "Each digit pass scans the current range once to count and once to reorder, so a pass is O(n). There are as many passes as digits d in the largest value, giving O(d n) time and O(n) space for the working copy and buckets.",
        uses: [
            "Selecting order statistics from integer keys without comparisons",
            "The selection step inside radix sort and radix heaps",
            "Low-level code where branch-free digit extraction is cheaper than comparisons",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Sorting and Searching (radix methods)",
            "CLRS, Introduction to Algorithms, Chapter 8 (counting and radix sort)",
        ],
        workedExample:
            "For [170,45,75,90,802,24,2,66] with k=3, the hundreds digit puts six values in bucket 0, so the rank stays in that bucket. The tens digit then narrows to the single value 45, and the units pass confirms it: the third smallest is 45.",
    },
    id: "radix-select",
    name: "MSD Radix Select",
    category: "searching",
    complexity: { time: "O(d·n)", space: "O(n)" },
    defaultInput: { array: [170, 45, 75, 90, 802, 24, 2, 66], k: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the full range, rank k-1, and the most significant digit",
        "count elements in the range for each digit 0..9",
        "find the bucket whose cumulative count contains the rank",
        "stably reorder the range by digit and keep only that bucket",
        "subtract the counts before the bucket from the rank",
        "move to the next digit and repeat while the range has > 1 element",
        "done: the remaining element is the k-th smallest",
    ],
};

export default module;
