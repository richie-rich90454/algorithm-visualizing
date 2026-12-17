/**
 * two-pass-heapify-sort.ts - JSort (Two-Pass Heapify + Insertion)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * This is the JSort attributed to Jason Morrison: partially order the array
 * twice with build-heap, once as a min-heap to pull smaller values toward the
 * front and once as a max-heap in the reversed view to push larger values
 * toward the back, then finish with insertion sort on the nearly ordered
 * result. The two heap passes are cheap O(n) partial sorts; they leave the
 * array close enough to sorted that insertion sort does almost no work.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for the heap passes plus O(n + inversions) for insertion
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Heap roots are YELLOW (comparing).
 *   - The two positions exchanged by a sift-down are RED (swapped).
 *   - The element being inserted is PINK (highlight).
 *   - The final array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct for any input: insertion sort is the safety net.
 *   - The two heap passes reduce the inversion count before the quadratic pass.
 *   - Not in place; the input is copied.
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

function siftMin(a: number[], root: number, size: number): number {
    let swaps = 0;
    let r = root;
    for (;;) {
        const l = 2 * r + 1;
        const rr = 2 * r + 2;
        let smallest = r;
        if (l < size && (a[l] as number) < (a[smallest] as number)) smallest = l;
        if (rr < size && (a[rr] as number) < (a[smallest] as number)) smallest = rr;
        if (smallest === r) break;
        const t = a[r] as number;
        a[r] = a[smallest] as number;
        a[smallest] = t;
        r = smallest;
        swaps += 1;
    }
    return swaps;
}

/**
 * Max-heapify in the reversed view: logical index j is physical n - 1 - j, so
 * the logical root sits at the end and larger values drift toward the back.
 */
function siftMaxMirrored(a: number[], root: number, size: number): number {
    const n = a.length;
    let swaps = 0;
    let r = root;
    for (;;) {
        const l = 2 * r + 1;
        const rr = 2 * r + 2;
        let largest = r;
        if (l < size && (a[n - 1 - l] as number) > (a[n - 1 - largest] as number)) largest = l;
        if (rr < size && (a[n - 1 - rr] as number) > (a[n - 1 - largest] as number)) largest = rr;
        if (largest === r) break;
        const p = n - 1 - r;
        const q = n - 1 - largest;
        const t = a[p] as number;
        a[p] = a[q] as number;
        a[q] = t;
        r = largest;
        swaps += 1;
    }
    return swaps;
}

/** Reference implementation used by the tests. */
export function twoPassHeapifyValues(values: number[]): number[] {
    const a = [...values];
    const n = a.length;
    for (let root = Math.floor(n / 2) - 1; root >= 0; root -= 1) siftMin(a, root, n);
    for (let root = Math.floor(n / 2) - 1; root >= 0; root -= 1) siftMaxMirrored(a, root, n);
    for (let i = 1; i < n; i += 1) {
        let j = i;
        while (j > 0 && (a[j - 1] as number) > (a[j] as number)) {
            const t = a[j - 1] as number;
            a[j - 1] = a[j] as number;
            a[j] = t;
            j -= 1;
        }
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 3, 8, 1, 9, 2, 7, 4, 6];
    const n = arr.length;
    let step = 0;
    let swaps = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { swaps, ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(
        new Map(),
        `JSort starts with ${n} value(s); two heap passes prepare a nearly ordered array.`,
        0,
    );

    for (let root = Math.floor(n / 2) - 1; root >= 0; root -= 1) {
        let r = root;
        for (;;) {
            const l = 2 * r + 1;
            const rr = 2 * r + 2;
            let smallest = r;
            if (l < n && (arr[l] as number) < (arr[smallest] as number)) smallest = l;
            if (rr < n && (arr[rr] as number) < (arr[smallest] as number)) smallest = rr;
            if (smallest === r) break;
            const t = arr[r] as number;
            arr[r] = arr[smallest] as number;
            arr[smallest] = t;
            swaps += 1;
            yield emit(
                new Map<number, EntityState>([
                    [r, "comparing"],
                    [smallest, "swapped"],
                ]),
                `Min-heap pass: swapped ${arr[smallest]} at ${smallest} with ${arr[r]} at ${r}.`,
                1,
                { root, swapA: r, swapB: smallest },
            );
            r = smallest;
        }
    }

    for (let root = Math.floor(n / 2) - 1; root >= 0; root -= 1) {
        let r = root;
        for (;;) {
            const l = 2 * r + 1;
            const rr = 2 * r + 2;
            let largest = r;
            if (l < n && (arr[n - 1 - l] as number) > (arr[n - 1 - largest] as number)) largest = l;
            if (rr < n && (arr[n - 1 - rr] as number) > (arr[n - 1 - largest] as number))
                largest = rr;
            if (largest === r) break;
            const p = n - 1 - r;
            const q = n - 1 - largest;
            const t = arr[p] as number;
            arr[p] = arr[q] as number;
            arr[q] = t;
            swaps += 1;
            yield emit(
                new Map<number, EntityState>([
                    [p, "comparing"],
                    [q, "swapped"],
                ]),
                `Reverse max-heap pass: swapped ${arr[q]} at ${q} with ${arr[p]} at ${p}.`,
                2,
                { root, swapA: p, swapB: q },
            );
            r = largest;
        }
    }

    for (let i = 1; i < n; i += 1) {
        let j = i;
        while (j > 0 && (arr[j - 1] as number) > (arr[j] as number)) {
            const t = arr[j - 1] as number;
            arr[j - 1] = arr[j] as number;
            arr[j] = t;
            yield emit(
                new Map<number, EntityState>([
                    [j - 1, "swapped"],
                    [j, "comparing"],
                ]),
                `Insertion pass: swapped ${arr[j]} at ${j} with ${arr[j - 1]} at ${j - 1}.`,
                3,
                { insertIndex: i, swapA: j - 1, swapB: j },
            );
            j -= 1;
        }
        yield emit(
            new Map<number, EntityState>([[j, "highlight"]]),
            `Position ${i} settled at ${j}.`,
            3,
            {
                insertIndex: i,
            },
        );
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) done.set(i, "sorted");
    yield emit(done, `Done: ${n} value(s) sorted as ${arr.join(", ")}.`, 4, {
        sorted: true,
        result: arr.join(" "),
    });
}

const module: AlgorithmModule = {
    id: "two-pass-heapify-sort",
    name: "JSort (Two-Pass Heapify)",
    category: "sorting",
    complexity: { time: "O(n log n) + inversions", space: "O(n)" },
    defaultInput: [5, 3, 8, 1, 9, 2, 7, 4, 6],
    visualType: "array",
    run,
    pseudocode: [
        "copy the input into a working array",
        "build a min-heap so smaller values drift toward the front",
        "build a max-heap in the reversed view so larger values drift toward the back",
        "insertion-sort the nearly ordered array",
        "done: report the sorted array",
    ],
    education: {
        intuition:
            "Two cheap partial sorts can make the final quadratic pass almost free. A min-heap puts every parent below its children, which drags small values left. Building a max-heap in the mirrored index space does the opposite, dragging large values right. What remains is a gently ruffled array that insertion sort handles in nearly linear time.",
        invariants: [
            "After the min-heap pass, every parent is no larger than its children.",
            "After the reverse max-heap pass, every logical parent (toward the end) is no smaller than its logical children.",
            "Insertion sort maintains a sorted prefix and only ever shifts larger values right.",
        ],
        correctness:
            "The two heap passes are rearrangements, so the multiset is unchanged. Insertion sort is correct on every input: at each step the prefix [0, i) is sorted, and inserting the next value into its place restores that invariant. The heap passes only reduce the number of shifts insertion sort must perform, so the final result is sorted regardless of how well they did.",
        complexityRationale:
            "Each build-heap is linear: the sum of the sift-down costs over the levels is O(n). Insertion sort costs O(n + inversions), and the heap passes remove many inversions, so the practical total is close to O(n log n) while the worst case stays O(n^2). The working copy is O(n) space.",
        uses: [
            "Teaching hybrid sorting and the effect of presorting on insertion sort",
            "A case study in partial orders produced by heapify passes",
            "An example of how the order of preprocessing passes matters",
        ],
        references: [
            "NIST Dictionary of Algorithms and Data Structures, JSort (attributed to Jason Morrison)",
            "NIST Dictionary of Algorithms and Data Structures, J sort",
            "CLRS, Introduction to Algorithms, Chapters 2 and 6",
        ],
        workedExample:
            "For [5, 3, 8, 1, 9, 2, 7, 4, 6], the min-heap pass pulls 1 toward the front. The reverse max-heap pass pushes 9 toward the back. The array is now much closer to sorted, so insertion sort moves only a few elements before finishing at [1, 2, 3, 4, 5, 6, 7, 8, 9].",
    },
};

export default module;
