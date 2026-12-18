/**
 * d-ary-heap-sort.ts – D-ary Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A binary heap gives each parent two children. A d-ary heap gives each parent
 * d children, packing the same n values into a shallower tree of height
 * log_d n. Heap sort still works the same way: build a max-heap, then
 * repeatedly move the root maximum to the end of the live region and sift the
 * new root down. The shallower tree means fewer sift levels and therefore
 * fewer swaps on the way down, at the price of comparing d children per level
 * instead of two. With d = 4 the tree is half as tall as a binary heap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – O(n) to build, O(log_d n) per extraction
 *   Space: O(1) auxiliary – in place, not stable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the array values.
 *   - The sifting node and its d children are YELLOW (comparing).
 *   - A parent/child exchange flashes RED (swapped).
 *   - The suffix already extracted is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable: sifting can move equal keys past each other.
 *   - Fewer swaps than binary heapsort for d > 2, more comparisons per level.
 *   - The array index arithmetic is child = d*parent + c + 1, c in [0, d).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the array of bar entities for a frame. */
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

/**
 * Pure d-ary heapsort used by the tests as a reference.
 *
 * @param values The array to sort (not mutated).
 * @param d The heap arity, at least 2.
 * @returns A new sorted array.
 */
export function dAryHeapSortValues(values: number[], d = 4): number[] {
    const a = [...values];
    const arity = Math.max(2, Math.floor(d));
    const n = a.length;

    const sift = (root: number, size: number): void => {
        let i = root;
        for (;;) {
            let largest = i;
            for (let c = 0; c < arity; c += 1) {
                const child = arity * i + c + 1;
                if (child < size && (a[child] as number) > (a[largest] as number)) {
                    largest = child;
                }
            }
            if (largest === i) break;
            const tmp = a[i] as number;
            a[i] = a[largest] as number;
            a[largest] = tmp;
            i = largest;
        }
    };

    for (let i = Math.floor((n - 2) / arity); i >= 0; i -= 1) sift(i, n);
    for (let end = n - 1; end > 0; end -= 1) {
        const tmp = a[0] as number;
        a[0] = a[end] as number;
        a[end] = tmp;
        sift(0, end);
    }
    return a;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [8, 3, 5, 1, 9, 2, 7, 4];
    const d = 4;
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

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
            meta: { comparisons, swaps, arity: d, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), `D-ary heap sort with arity ${d}: every parent has ${d} children.`, 0);

    const n = arr.length;
    if (n <= 1) {
        yield emit(
            new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
            n === 0 ? "Empty array – already sorted." : "A single element is already sorted.",
            6,
        );
        return;
    }

    function* siftDown(root: number, size: number): Generator<VisualFrame, void, unknown> {
        let i = root;
        for (;;) {
            const probe = new Map<number, EntityState>([[i, "comparing"]]);
            for (let c = 0; c < d; c += 1) {
                const child = d * i + c + 1;
                if (child < size) probe.set(child, "comparing");
            }
            yield emit(
                probe,
                `Compare ${arr[i]} at index ${i} with its children in the ${size}-element heap.`,
                2,
                {
                    root: i,
                    heapSize: size,
                },
            );

            let largest = i;
            for (let c = 0; c < d; c += 1) {
                const child = d * i + c + 1;
                if (child >= size) continue;
                comparisons += 1;
                if ((arr[child] as number) > (arr[largest] as number)) largest = child;
            }
            if (largest === i) break;

            const tmp = arr[i] as number;
            arr[i] = arr[largest] as number;
            arr[largest] = tmp;
            swaps += 1;
            yield emit(
                new Map<number, EntityState>([
                    [i, "swapped"],
                    [largest, "swapped"],
                ]),
                `Child ${arr[i]} is larger – swap it up to index ${i}.`,
                3,
                { root: i, heapSize: size },
            );
            i = largest;
        }
    }

    const firstParent = Math.floor((n - 2) / d);
    yield emit(
        new Map([[0, "highlight"]]),
        `Heapify starting from the last parent, index ${firstParent}.`,
        1,
        {
            heapSize: n,
        },
    );
    for (let i = firstParent; i >= 0; i -= 1) {
        yield emit(new Map([[i, "highlight"]]), `Sift down the subtree rooted at index ${i}.`, 1, {
            root: i,
            heapSize: n,
        });
        yield* siftDown(i, n);
    }
    yield emit(new Map([[0, "pivot"]]), `Max-heap built: ${arr[0]} is the largest value.`, 4, {
        heapSize: n,
    });

    for (let end = n - 1; end > 0; end -= 1) {
        const tmp = arr[0] as number;
        arr[0] = arr[end] as number;
        arr[end] = tmp;
        swaps += 1;
        yield emit(
            new Map<number, EntityState>([
                [0, "swapped"],
                [end, "sorted"],
            ]),
            `Move the maximum ${arr[end]} to its final index ${end}.`,
            5,
            { heapSize: end },
        );
        yield* siftDown(0, end);
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Sorted ${arr.length} values with ${comparisons} comparisons and ${swaps} swaps.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "d-ary-heap-sort",
    name: "D-ary Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(1)" },
    defaultInput: [8, 3, 5, 1, 9, 2, 7, 4],
    visualType: "array",
    run,
    pseudocode: [
        "arrange the array as a complete d-ary tree (child = d·i + c + 1)",
        "for i ← ⌊(n-2)/d⌋ down to 0: sift-down(i, n) to build the max-heap",
        "compare A[i] with its d children and track the largest",
        "if a child is larger: swap it up and continue sifting from there",
        "heap built: A[0] holds the maximum of the live region",
        "for end ← n-1 down to 1: swap A[0], A[end]; sift-down(0, end)",
        "done: A is sorted in nondecreasing order",
    ],
    education: {
        intuition:
            "A heap is a tree stored in an array. The only thing that changes when a parent has four children instead of two is the index arithmetic and the width of each comparison: the tree gets shorter, so a value sinks to the bottom in fewer exchanges, but each exchange step has more children to inspect. Heap sort exploits that by first building the heap bottom-up, then repeatedly parking the root maximum at the end.",
        invariants: [
            "During extraction, A[0..end] is a max-heap and A[end+1..n-1] is sorted with every element at least as large as anything left in the heap.",
            "Every parent in the heap is greater than or equal to each of its d children.",
            "The array is a permutation of the input at every frame: nothing is lost or duplicated.",
        ],
        correctness:
            "Sifting a node down restores the heap property for its subtree because it follows the largest child and stops only when no child is larger. Building from the last parent to the root therefore makes the whole array a max-heap. Extracting the root puts the global maximum in its final position, and the remaining prefix is re-heapified by one sift. Induction on the shrinking prefix leaves a fully sorted array.",
        complexityRationale:
            "A heap with n nodes and arity d has height log_d n, so one sift costs O(d log_d n) comparisons and O(log_d n) swaps. There are n extractions, giving O(n log n) time; the build phase is O(n) because most nodes are near the leaves. The sort is in place with only index variables, so the extra space is constant.",
        uses: [
            "In-place worst-case O(n log n) sorting with no recursion",
            "Priority queues where a wider tree reduces pointer chasing",
            "Situations where writes are expensive and comparisons are cheap",
        ],
        references: [
            "Johnson, Priority Queues with d-ary Heaps, 1975",
            "CLRS, Introduction to Algorithms, Chapters 6 and 19 (d-ary heaps)",
            "Knuth, The Art of Computer Programming, Volume 3, Section 5.2.3",
        ],
        workedExample:
            "For [8, 3, 5, 1, 9, 2, 7, 4] with d = 4, index 0 has children 1, 2, 3, 4. After heapifying, 9 rises to the root. The first extraction swaps 9 with the last element and sifts the new root down through its four children, leaving 9 fixed at the end. Repeating this n-1 times yields [1, 2, 3, 4, 5, 7, 8, 9].",
    },
};

export default module;
