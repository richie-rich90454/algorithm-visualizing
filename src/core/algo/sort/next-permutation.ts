/**
 * next-permutation.ts - Next Lexicographic Permutation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rearranges a sequence into the next permutation in lexicographic order, or
 * into the smallest permutation when the input is already the largest.
 *
 * The suffix after the rightmost ascent is nonincreasing. Swapping the pivot
 * with the rightmost value greater than it, then reversing that suffix, yields
 * the smallest arrangement larger than the input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each scan and the reversal touch every index once
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under comparison is YELLOW (comparing).
 *   - The pivot is PINK (pivot).
 *   - Swapped positions flash RED (swapped).
 *   - The finished permutation turns GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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
    const task = (input as { values?: number[] } | null) ?? {};
    const arr = Array.isArray(task.values) ? [...task.values] : [1, 3, 5, 4, 2];
    let step = 0;
    let comparisons = 0;
    let swaps = 0;
    let pivot = -1;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, swaps, pivot, ...extra },
    });

    const reverseRange = (lo: number, hi: number): VisualFrame[] => {
        const frames: VisualFrame[] = [];
        while (lo < hi) {
            frames.push(
                frame(
                    new Map<number, EntityState>([
                        [lo, "comparing"],
                        [hi, "comparing"],
                    ]),
                    `Reverse the suffix: compare positions ${lo} and ${hi}.`,
                    5,
                    { lo, hi },
                ),
            );
            step += 1;
            const left = arr[lo] as number;
            arr[lo] = arr[hi] as number;
            arr[hi] = left;
            swaps += 1;
            frames.push(
                frame(
                    new Map<number, EntityState>([
                        [lo, "swapped"],
                        [hi, "swapped"],
                    ]),
                    `Swap ${arr[hi]} and ${arr[lo]} while reversing.`,
                    5,
                    { lo, hi },
                ),
            );
            step += 1;
            lo += 1;
            hi -= 1;
        }
        return frames;
    };

    yield frame(new Map(), `Next permutation of [${arr.join(", ")}].`, 0);
    step += 1;

    let i = arr.length - 2;
    while (i >= 0) {
        comparisons += 1;
        yield frame(
            new Map<number, EntityState>([
                [i, "comparing"],
                [i + 1, "comparing"],
            ]),
            `Check a[${i}] = ${arr[i]} against a[${i + 1}] = ${arr[i + 1]}.`,
            2,
            { i },
        );
        step += 1;
        if ((arr[i] as number) < (arr[i + 1] as number)) {
            break;
        }
        i -= 1;
    }

    if (i < 0) {
        yield frame(
            new Map(),
            "No ascent found: this is the largest permutation, so wrap to the smallest.",
            2,
        );
        step += 1;
        let lo = 0;
        let hi = arr.length - 1;
        while (lo < hi) {
            const left = arr[lo] as number;
            arr[lo] = arr[hi] as number;
            arr[hi] = left;
            swaps += 1;
            yield frame(
                new Map<number, EntityState>([
                    [lo, "swapped"],
                    [hi, "swapped"],
                ]),
                `Wrap around by swapping ${arr[hi]} and ${arr[lo]}.`,
                5,
                { lo, hi },
            );
            step += 1;
            lo += 1;
            hi -= 1;
        }
        yield frame(
            new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
            `Done: wrapped to [${arr.join(", ")}].`,
            6,
            { result: [...arr], wrapped: true },
        );
        return;
    }

    pivot = i;
    yield frame(
        new Map<number, EntityState>([[i, "pivot"]]),
        `Pivot at index ${i} (value ${arr[i]}).`,
        1,
        { i },
    );
    step += 1;

    let j = arr.length - 1;
    while (j > i) {
        comparisons += 1;
        yield frame(
            new Map<number, EntityState>([
                [i, "pivot"],
                [j, "comparing"],
            ]),
            `Look for a value greater than the pivot: a[${j}] = ${arr[j]}.`,
            3,
            { i, j },
        );
        step += 1;
        if ((arr[j] as number) > (arr[i] as number)) {
            break;
        }
        j -= 1;
    }

    const pivotValue = arr[i] as number;
    arr[i] = arr[j] as number;
    arr[j] = pivotValue;
    swaps += 1;
    yield frame(
        new Map<number, EntityState>([
            [i, "swapped"],
            [j, "swapped"],
        ]),
        `Swap pivot ${arr[j]} with ${arr[i]}.`,
        4,
        { i, j },
    );
    step += 1;

    for (const next of reverseRange(i + 1, arr.length - 1)) {
        yield next;
    }

    yield frame(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Done: the next permutation is [${arr.join(", ")}].`,
        6,
        { result: [...arr], wrapped: false },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the permutations of a sequence in dictionary order. To move one step forward, keep the longest possible prefix and change the earliest place that can grow. That place is the rightmost index where the sequence still rises; everything to its right is already as large as possible, so the smallest larger arrangement swaps in the smallest bigger value and then sorts the tail ascending by reversing it.",
        invariants: [
            "The suffix starting at i + 1 is nonincreasing before the pivot is chosen.",
            "Every index to the right of the pivot scan is at least its right neighbor.",
            "After the reversal, the suffix is nondecreasing, the smallest arrangement of those values.",
        ],
        correctness:
            "Let i be the largest index with a[i] < a[i+1]. Any permutation larger than a must differ at some index at or before i, and the smallest such change increases a[i] as little as possible. The rightmost j with a[j] > a[i] is the smallest value in the nonincreasing suffix that exceeds a[i], so swapping i and j gives the smallest possible value at position i. The suffix is then nonincreasing and reversing it makes it the smallest ordering, which is exactly the next permutation. If no ascent exists, a is the largest permutation and reversing it gives the smallest.",
        complexityRationale:
            "The pivot scan, the successor scan, and the reversal each move a single pointer across the array once, so the total work is O(n). Only a few indices and one temporary value are stored, giving O(1) auxiliary space.",
        uses: [
            "Generating permutations in lexicographic order without storing them all",
            "Producing the next arrangement in combinatorial enumeration",
            "Solving the classic next-permutation interview problem",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 4A, Section 7.2.1.2 (Algorithm L)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, problem on permutations",
        ],
        workedExample:
            "For [1, 3, 5, 4, 2] the rightmost ascent is 3 < 5 at index 1. The rightmost value greater than 3 is 4 at index 3. Swapping gives [1, 4, 5, 3, 2] and reversing the suffix [5, 3, 2] gives [1, 4, 2, 3, 5].",
    },
    id: "next-permutation",
    name: "Next Permutation",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { values: [1, 3, 5, 4, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "start with the current sequence a",
        "i ← largest index with a[i] < a[i+1], scanning from the right",
        "if no such i exists: reverse a and stop",
        "j ← largest index with a[j] > a[i], scanning from the right",
        "swap a[i] and a[j]",
        "reverse the suffix a[i+1 .. n-1]",
        "done: a is the next lexicographic permutation",
    ],
};

export default module;
