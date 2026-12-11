/**
 * median-heap.ts – Median Heap
 *
 * Two binary heaps split a stream around its running median: a max-heap keeps
 * the smaller half and a min-heap keeps the larger half. The halves differ in
 * size by at most one, so the median is read from the two roots in O(1) and
 * each insertion or rebalance costs O(log n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert:  O(log n)
 *   Median:  O(1)
 *   Space:   O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the lower max-heap, row 1 is the upper min-heap.
 *   - The two roots are PIVOTs because they feed the median.
 *   - A key that just moved is COMPARING while it is reinserted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every key in the lower heap is at most every key in the upper heap.
 *   - The lower heap is never smaller than the upper heap.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Restore max-heap or min-heap order after appending at index. */
function siftUp(heap: number[], index: number, isMax: boolean): void {
    let i = index;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        const child = heap[i] ?? 0;
        const above = heap[parent] ?? 0;
        const rises = isMax ? child > above : child < above;
        if (!rises) {
            return;
        }
        heap[i] = above;
        heap[parent] = child;
        i = parent;
    }
}

/** Restore max-heap or min-heap order after replacing the root. */
function siftDown(heap: number[], index: number, isMax: boolean): void {
    let i = index;
    for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let best = i;
        if (left < heap.length) {
            const candidate = heap[left] ?? 0;
            const current = heap[best] ?? 0;
            if (isMax ? candidate > current : candidate < current) {
                best = left;
            }
        }
        if (right < heap.length) {
            const candidate = heap[right] ?? 0;
            const current = heap[best] ?? 0;
            if (isMax ? candidate > current : candidate < current) {
                best = right;
            }
        }
        if (best === i) {
            return;
        }
        const tmp = heap[i] ?? 0;
        heap[i] = heap[best] ?? 0;
        heap[best] = tmp;
        i = best;
    }
}

/** Push a key and restore heap order. */
function pushKey(heap: number[], value: number, isMax: boolean): void {
    heap.push(value);
    siftUp(heap, heap.length - 1, isMax);
}

/** Remove and return the root, restoring heap order. */
function popKey(heap: number[], isMax: boolean): number {
    const top = heap[0] ?? 0;
    const last = heap.pop() ?? 0;
    if (heap.length > 0) {
        heap[0] = last;
        siftDown(heap, 0, isMax);
    }
    return top;
}

/** The Median Heap generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = Array.isArray(task.values) ? task.values : [5, 15, 1, 3, 8, 7, 9, 2];

    const lower: number[] = [];
    const upper: number[] = [];
    let step = 0;

    const build = (message: string, line: number, hot: Set<string>): VisualFrame => {
        const entities: VisualEntity[] = [];
        lower.forEach((value, index) => {
            const id = `lower-${index}`;
            entities.push({
                id,
                type: "cell" as const,
                label: String(value),
                value,
                state: (hot.has(id) ? "comparing" : index === 0 ? "pivot" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, heap: "lower" },
            });
        });
        upper.forEach((value, index) => {
            const id = `upper-${index}`;
            entities.push({
                id,
                type: "cell" as const,
                label: String(value),
                value,
                state: (hot.has(id) ? "comparing" : index === 0 ? "pivot" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, heap: "upper" },
            });
        });
        const median =
            lower.length === upper.length
                ? lower.length === 0
                    ? 0
                    : ((lower[0] ?? 0) + (upper[0] ?? 0)) / 2
                : (lower[0] ?? upper[0] ?? 0);
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { lowerSize: lower.length, upperSize: upper.length, median },
        };
    };

    yield build("Empty lower max-heap and upper min-heap; no median yet.", 0, new Set());
    step += 1;

    for (const value of values) {
        if (lower.length === 0 || value <= (lower[0] ?? 0)) {
            pushKey(lower, value, true);
            yield build(`Insert ${value} into the lower max-heap.`, 1, new Set(["lower-0"]));
            step += 1;
        } else {
            pushKey(upper, value, false);
            yield build(`Insert ${value} into the upper min-heap.`, 2, new Set(["upper-0"]));
            step += 1;
        }
        if (lower.length > upper.length + 1) {
            const moved = popKey(lower, true);
            pushKey(upper, moved, false);
            yield build(`Lower half is too large: move ${moved} up.`, 3, new Set(["upper-0"]));
            step += 1;
        } else if (upper.length > lower.length) {
            const moved = popKey(upper, false);
            pushKey(lower, moved, true);
            yield build(`Upper half is larger: move ${moved} down.`, 4, new Set(["lower-0"]));
            step += 1;
        }
        const median =
            lower.length === upper.length
                ? ((lower[0] ?? 0) + (upper[0] ?? 0)) / 2
                : (lower[0] ?? 0);
        yield build(`Running median is ${median}.`, 5, new Set());
        step += 1;
    }

    yield build("Done: both halves hold every value and the final median is available.", 6, new Set());
}

/** The Median Heap module, registered with the engine. */
const module: AlgorithmModule = {
    id: "median-heap",
    name: "Median Heap",
    category: "data-structures",
    complexity: { time: "O(log n) insert", space: "O(n)" },
    defaultInput: { values: [5, 15, 1, 3, 8, 7, 9, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize empty lower max-heap and upper min-heap",
        "insert value into lower when it is at most the lower maximum",
        "otherwise insert value into the upper min-heap",
        "rebalance: move the lower maximum up when lower is too large",
        "rebalance: move the upper minimum down when upper is larger",
        "median is the lower maximum, or the mean of both roots",
        "done: every value is stored and the running median is available",
    ],
    education: {
        intuition:
            "Keep the smaller half of the stream in a max-heap and the larger half in a min-heap. The largest small value and the smallest large value sit at the two roots, so the median is one lookup or an average of two. Rebalancing after each insert keeps the halves within one element of each other.",
        invariants: [
            "Every key in the lower heap is at most every key in the upper heap.",
            "The lower heap holds either the same number of keys as the upper heap or one more.",
            "When the total count is odd, the median is the root of the lower heap.",
        ],
        correctness:
            "A new key goes to the lower heap when it is not above the current lower maximum, and to the upper heap otherwise, so the cross-heap order is preserved. Moving a root between heaps when sizes drift restores the balance invariant. With the two invariants holding, the middle key or the average of the two middle keys is exactly the median.",
        complexityRationale:
            "Each insert touches one heap path of height O(log n), and a rebalance moves at most one key between heaps, also O(log n). Reading the median only inspects the two roots, O(1). Every key is stored once, so space is O(n).",
        uses: [
            "Running median over a data stream",
            "Robust statistics that resist outliers",
            "Online percentile tracking in monitoring systems",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 6 on heaps",
            "P. Brass, Advanced Data Structures, Chapter 3",
        ],
        workedExample:
            "Insert 5, 15, 1: after 5 and 15 the median is 10, then 1 makes the lower heap too large and 5 moves up, so the median becomes 5. Inserting 3 moves 3 back down and the median becomes 4.",
    },
};

export default module;
