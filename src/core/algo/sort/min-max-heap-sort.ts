/**
 * min-max-heap-sort.ts – Min-Max Heap Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A min-max heap is a complete binary tree whose levels alternate between
 * "max" levels and "min" levels: the root is the maximum, its children are
 * minima, their children are maxima, and so on. This module builds such a heap
 * by insertion, then repeatedly swaps the root (the maximum of the heap) with
 * the last heap slot and trickles the new root down. Trickling compares the
 * element with both its children and its grandchildren, which is what keeps
 * the alternating level order intact. The sorted suffix grows from the right,
 * exactly like ordinary heapsort, but the heap supports both extremes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – each insertion and extraction repairs O(log n) levels
 *   Space: O(1) auxiliary – the heap lives inside the array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being sifted is YELLOW (comparing).
 *   - Swapped positions flash RED (swapped).
 *   - The sorted suffix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - In place.
 *   - A double-ended priority queue: both the minimum and maximum are O(1)
 *     to inspect and O(log n) to remove.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with initial positions.
 */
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
 * The Min-Max Heap Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 1, 8, 5, 3];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const level = (index: number): number => Math.floor(Math.log2(index + 1));
    const isMaxLevel = (index: number): boolean => level(index) % 2 === 0;
    const parentOf = (index: number): number => (index - 1) >> 1;
    const grandparentOf = (index: number): number => {
        const parent = parentOf(index);
        return parent > 0 ? parentOf(parent) : -1;
    };

    /** Yield one frame and advance the step counter. */
    function* emit(
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): Generator<VisualFrame, void, unknown> {
        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, swaps },
        };
        step += 1;
    }

    // Frame 0: the untouched input, treated as a not-yet-valid heap.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – build a max-min heap one element at a time.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, swaps },
    };
    step += 1;

    /** Swap two slots and show the result. */
    function* swap(
        i: number,
        j: number,
        description: string,
        line: number,
    ): Generator<VisualFrame, void, unknown> {
        const left = arr[i] as number;
        const right = arr[j] as number;
        arr[i] = right;
        arr[j] = left;
        swaps += 1;
        const states = new Map<number, EntityState>([
            [i, "swapped"],
            [j, "swapped"],
        ]);
        yield* emit(states, description, line);
    }

    /** Bubble a value up through max levels. */
    function* bubbleUpMax(index: number): Generator<VisualFrame, void, unknown> {
        const grandparent = grandparentOf(index);
        if (grandparent < 0) {
            return;
        }
        comparisons += 1;
        if ((arr[index] as number) > (arr[grandparent] as number)) {
            yield* swap(index, grandparent, "Bubble up through max levels.", 1);
            yield* bubbleUpMax(grandparent);
        }
    }

    /** Bubble a value up through min levels. */
    function* bubbleUpMin(index: number): Generator<VisualFrame, void, unknown> {
        const grandparent = grandparentOf(index);
        if (grandparent < 0) {
            return;
        }
        comparisons += 1;
        if ((arr[index] as number) < (arr[grandparent] as number)) {
            yield* swap(index, grandparent, "Bubble up through min levels.", 1);
            yield* bubbleUpMin(grandparent);
        }
    }

    /** Restore the heap property after inserting the value at `index`. */
    function* bubbleUp(index: number): Generator<VisualFrame, void, unknown> {
        if (index === 0) {
            return;
        }
        const parent = parentOf(index);
        comparisons += 1;
        if (isMaxLevel(index)) {
            if ((arr[index] as number) < (arr[parent] as number)) {
                yield* swap(index, parent, "Inserted value is below a min-level parent – swap.", 1);
                yield* bubbleUpMin(parent);
            } else {
                yield* bubbleUpMax(index);
            }
        } else {
            if ((arr[index] as number) > (arr[parent] as number)) {
                yield* swap(index, parent, "Inserted value is above a max-level parent – swap.", 1);
                yield* bubbleUpMax(parent);
            } else {
                yield* bubbleUpMin(index);
            }
        }
    }

    /** Trickle a value down through max levels. */
    function* trickleDownMax(index: number, size: number): Generator<VisualFrame, void, unknown> {
        for (;;) {
            const left = 2 * index + 1;
            const right = left + 1;
            if (left >= size) {
                return;
            }

            let target = left;
            let targetIsGrandchild = false;
            comparisons += 1;
            if (right < size && (arr[right] as number) > (arr[left] as number)) {
                target = right;
            }

            // Grandchildren always beat children when they are larger.
            for (const child of [left, right]) {
                if (child >= size) {
                    continue;
                }
                for (const grandchild of [2 * child + 1, 2 * child + 2]) {
                    if (grandchild < size) {
                        comparisons += 1;
                        if ((arr[grandchild] as number) > (arr[target] as number)) {
                            target = grandchild;
                            targetIsGrandchild = true;
                        }
                    }
                }
            }

            if (targetIsGrandchild) {
                comparisons += 1;
                if ((arr[target] as number) > (arr[index] as number)) {
                    yield* swap(index, target, "Swap with the largest grandchild.", 4);
                }
                const parent = parentOf(target);
                comparisons += 1;
                if ((arr[target] as number) < (arr[parent] as number)) {
                    yield* swap(
                        target,
                        parent,
                        "Grandchild is below its parent – fix the pair.",
                        4,
                    );
                }
                index = target;
            } else {
                comparisons += 1;
                if ((arr[target] as number) > (arr[index] as number)) {
                    yield* swap(index, target, "Swap with the larger child.", 3);
                }
                return;
            }
        }
    }

    // ------------------------------------------------------------------
    // Phase 1: build the max-min heap by insertion.
    // ------------------------------------------------------------------
    for (let i = 1; i < n; i += 1) {
        yield* bubbleUp(i);
    }

    yield* emit(new Map(), "Max-min heap built – the root now holds the maximum.", 1);

    // ------------------------------------------------------------------
    // Phase 2: extract the maximum to the end of the heap.
    // ------------------------------------------------------------------
    for (let end = n - 1; end > 0; end -= 1) {
        yield* swap(0, end, `Move the maximum ${arr[end]} to its final index ${end}.`, 2);
        yield* trickleDownMax(0, end);

        const placedStates = new Map<number, EntityState>();
        for (let k = end; k < n; k += 1) {
            placedStates.set(k, "sorted");
        }
        yield* emit(placedStates, `Heap shrinks to ${end} elements.`, 5);
    }

    // Final frame: the whole array is sorted.
    const sortedStates = new Map<number, EntityState>();
    arr.forEach((_, index) => sortedStates.set(index, "sorted"));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted with ${comparisons} comparisons and ${swaps} swaps.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { comparisons, swaps, values: [...arr] },
    };
}

/** The Min-Max Heap Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "min-max-heap-sort",
    name: "Min-Max Heap Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(1)" },
    defaultInput: [7, 2, 9, 4, 1, 8, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: insert each value into a max-min heap",
        "bubble up: compare with parent, then with grandparent on the same level",
        "swap the heap root (maximum) with the last heap slot",
        "trickle the new root down, comparing children and grandchildren",
        "swap with the largest grandchild, then repair its parent if needed",
        "shrink the heap and repeat until one element remains",
        "done: the array is sorted ascending",
    ],
    education: {
        intuition:
            "A min-max heap stores maxima on even levels and minima on odd levels. That gives O(1) access to both ends of the data. Heapsort only needs the maximum, so we keep the alternating structure and extract the root to the back of the array.",
        invariants: [
            "Every node on a max level is at least its descendants two levels below.",
            "Every node on a min level is at most its descendants two levels below.",
            "The suffix after the heap region is sorted and holds the largest extracted values.",
        ],
        correctness:
            "Insertion restores the level property by bubbling through same-type levels. Extraction places the root maximum at the end of the heap and trickles the replacement down, comparing children and grandchildren so the alternating property is restored. Induction on the shrinking heap shows every extracted value is the next largest.",
        complexityRationale:
            "The heap has height O(log n). Each insertion bubbles up at most half the levels, and each extraction tricks down at most half the levels, comparing a constant number of children and grandchildren per level. Total work is O(n log n) with O(1) extra space.",
        uses: [
            "Double-ended priority queues",
            "Sliding-window maximum and minimum",
            "Teaching heap variants beyond the binary heap",
        ],
        references: [
            "Atkinson, Sack, Santoro, Strothotte, Min-Max Heaps and Generalized Priority Queues (1986)",
            "CLRS, Introduction to Algorithms, Chapter 6",
        ],
        workedExample:
            "Heap [7, 2, 9, 4, 1, 8, 5, 3] has root 7 on a max level and children 2, 9 on a min level. After inserting 10, it swaps with the min-level child 2, then bubbles through max levels to the root. Extracting 10 to the end and trickling restores the structure for the smaller heap.",
    },
};

export default module;
