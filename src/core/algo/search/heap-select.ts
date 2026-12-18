/**
 * heap-select.ts – Heap Select
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Heap select finds the k-th smallest element by keeping a bounded max-heap
 * of the k smallest values seen so far. Each new element is compared with the
 * heap maximum: if the heap is not full it is pushed, otherwise it replaces
 * the maximum only when it is smaller. After one pass the heap maximum is
 * exactly the k-th smallest element, and the heap holds the k smallest values
 * in any order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log k) – one heap operation per element, heap height log k
 *   Space: O(k) – the bounded heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under consideration is YELLOW (comparing).
 *   - Elements currently inside the heap are PINK (highlight).
 *   - Elements already discarded are GREY (visited).
 *   - The final heap maximum, the answer, turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Beats sorting-based selection when k is much smaller than n.
 *   - Streaming friendly: it never needs the whole array at once.
 *   - With k = 1 it degenerates to a running minimum.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HeapEntry {
    value: number;
    index: number;
}

/** Sift an entry up toward the root of a max-heap. */
function siftUp(heap: HeapEntry[]): void {
    let i = heap.length - 1;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if ((heap[parent] as HeapEntry).value >= (heap[i] as HeapEntry).value) break;
        [heap[parent], heap[i]] = [heap[i] as HeapEntry, heap[parent] as HeapEntry];
        i = parent;
    }
}

/** Restore the max-heap property at the root after it was overwritten. */
function siftDown(heap: HeapEntry[]): void {
    let i = 0;
    for (;;) {
        const left = 2 * i + 1;
        const right = 2 * i + 2;
        let largest = i;
        if (
            left < heap.length &&
            (heap[left] as HeapEntry).value > (heap[largest] as HeapEntry).value
        ) {
            largest = left;
        }
        if (
            right < heap.length &&
            (heap[right] as HeapEntry).value > (heap[largest] as HeapEntry).value
        ) {
            largest = right;
        }
        if (largest === i) break;
        [heap[largest], heap[i]] = [heap[i] as HeapEntry, heap[largest] as HeapEntry];
        i = largest;
    }
}

/**
 * Pure heap-select: the k-th smallest value, or null for an empty array.
 *
 * @param array The unsorted values.
 * @param k One-based rank, clamped into [1, array.length].
 */
export function heapSelect(array: number[], k: number): number | null {
    if (array.length === 0) return null;
    const rank = Math.min(Math.max(1, Math.floor(k)), array.length);
    const heap: HeapEntry[] = [];
    for (let index = 0; index < array.length; index += 1) {
        const value = array[index] as number;
        if (heap.length < rank) {
            heap.push({ value, index });
            siftUp(heap);
        } else if (value < (heap[0] as HeapEntry).value) {
            heap[0] = { value, index };
            siftDown(heap);
        }
    }
    return (heap[0] as HeapEntry).value;
}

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[]; k?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [9, 3, 7, 1, 5, 8, 2, 6, 4];
    const k =
        typeof task.k === "number" && task.k >= 1
            ? Math.min(Math.floor(task.k), Math.max(arr.length, 1))
            : 5;

    let step = 0;
    let comparisons = 0;
    const heap: HeapEntry[] = [];
    const inHeap = (): Set<number> => new Set(heap.map((entry) => entry.index));

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Heap select keeps the ${k} smallest values in a bounded max-heap while scanning ${arr.length} elements.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, k, heapSize: 0 },
    };
    step += 1;

    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty array – there is no k-th element.",
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, k, heapSize: 0 },
        };
        return;
    }

    for (let i = 0; i < arr.length; i += 1) {
        const value = arr[i] as number;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map([[i, "comparing" as EntityState]])),
            edges: [],
            description: `Scan value ${value} at index ${i} with heap size ${heap.length} (capacity ${k}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, k, heapSize: heap.length },
        };
        step += 1;
        let action: "push" | "replace" | "skip";
        if (heap.length < k) {
            heap.push({ value, index: i });
            siftUp(heap);
            action = "push";
        } else {
            comparisons += 1;
            if (value < (heap[0] as HeapEntry).value) {
                heap[0] = { value, index: i };
                siftDown(heap);
                action = "replace";
            } else {
                action = "skip";
            }
        }

        const states = new Map<number, EntityState>();
        for (let j = 0; j < arr.length; j += 1) {
            if (j < i && !inHeap().has(j)) states.set(j, "visited");
        }
        for (const index of inHeap()) states.set(index, "highlight");
        states.set(i, "comparing");
        const maxValue = heap.length > 0 ? (heap[0] as HeapEntry).value : 0;
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description:
                action === "push"
                    ? `Index ${i} (${value}): heap has room, push it – heap maximum is ${maxValue}.`
                    : action === "replace"
                      ? `Index ${i} (${value}): smaller than heap maximum ${maxValue}, replace the root.`
                      : `Index ${i} (${value}): not smaller than heap maximum ${maxValue}, discard it.`,
            codeLineNumber: action === "push" ? 2 : 3,
            layout: "array",
            meta: { comparisons, k, heapSize: heap.length, heapMax: maxValue },
        };
        step += 1;
    }

    const answer = (heap[0] as HeapEntry).value;
    const answerStates = new Map<number, EntityState>();
    for (const entry of heap) answerStates.set(entry.index, "highlight");
    answerStates.set((heap[0] as HeapEntry).index, "sorted");
    yield {
        stepNumber: step,
        entities: makeBars(arr, answerStates),
        edges: [],
        description: `The ${k}-th smallest value is ${answer}; the heap now holds the ${heap.length} smallest elements.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, k, heapSize: heap.length, answer },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of sorting everything, keep only the k smallest values seen so far in a max-heap. The heap maximum is the weakest of those survivors, so any new value larger than it can be thrown away immediately; a smaller value evicts it. After the scan the weakest survivor is exactly the k-th smallest.",
        invariants: [
            "The heap always holds the k smallest values of the prefix processed so far (or all of them when fewer than k were seen).",
            "The heap root is the largest value currently kept, so it is the k-th smallest of the prefix.",
            "Every discarded value is at least the heap root at the time it was discarded, hence it cannot be among the k smallest.",
        ],
        correctness:
            "By induction on the number of processed elements the heap contains the k smallest of the prefix: a new value enters only if it beats the current k-th smallest, and then it is one of the new k smallest. At the end of the scan the prefix is the whole array, so the root is the k-th smallest overall.",
        complexityRationale:
            "Each element triggers at most one heap insertion or replacement, and a heap of size at most k has height log k, so the scan costs O(n log k). The heap stores at most k entries, giving O(k) space.",
        uses: [
            "Streaming top-k and percentile queries",
            "Order statistics when k is tiny compared to n",
            "Bounded-memory selection over data that does not fit in RAM",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 6 (heaps) and Chapter 9 (selection)",
            "Knuth, The Art of Computer Programming, Vol. 3, Sorting and Searching",
        ],
        workedExample:
            "For [9,3,7,1,5,8,2,6,4] with k=5: the heap fills with 9,3,7,1,5 and its maximum is 9. Then 8 replaces 9, 2 replaces the new maximum 8? no, 2 replaces 7, 6 replaces 5, and 4 replaces 6. The survivors are 1,2,3,4,5 and the root 5 is the fifth smallest.",
    },
    id: "heap-select",
    name: "Heap Select",
    category: "searching",
    complexity: { time: "O(n log k)", space: "O(k)" },
    defaultInput: { array: [9, 3, 7, 1, 5, 8, 2, 6, 4], k: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize an empty max-heap and target rank k",
        "for each value x in the array:",
        "if heap size < k: push x and sift up",
        "else compare x with the heap maximum: replace the root if smaller, otherwise discard",
        "done: the heap maximum is the k-th smallest value",
    ],
};

export default module;
