/**
 * min-max-median-heap.ts - Min-Max-Median Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The median sits at the root. Keys at or below it live in a min-heap on the
 * left, so the left root is the global minimum. Keys at or above it live in a
 * max-heap on the right, so the right root is the global maximum. find-min,
 * find-max, and find-median are therefore three root reads, and the two heaps
 * stay balanced so the root is always the lower median.
 *
 * This differs from a plain median heap, which has no median root and cannot
 * delete the median directly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) find-min/max/median, O(n) worst case per insert or delete
 *          because the boundary key is found by scanning a heap
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the median root, row 1 the left min-heap, row 2 the right max-heap.
 *   - The cell being moved is YELLOW (comparing); the median is ORANGE.
 *   - Removed medians accumulate in the meta output.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every left key ≤ median ≤ every right key.
 *   - right.size = left.size or right.size = left.size + 1.
 *
 * shortcut: the boundary key of a heap is found by a linear scan, O(n) per
 * rebalance; add an auxiliary position index if logarithmic updates matter.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Op = ["insert", number] | ["delete-median"];

function siftUp(heap: number[], index: number, before: (a: number, b: number) => boolean): void {
    while (index > 0) {
        const parent = (index - 1) >> 1;
        if (!before(heap[index] as number, heap[parent] as number)) {
            break;
        }
        [heap[index], heap[parent]] = [heap[parent] as number, heap[index] as number];
        index = parent;
    }
}

function siftDown(heap: number[], index: number, before: (a: number, b: number) => boolean): void {
    for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let best = index;
        if (left < heap.length && before(heap[left] as number, heap[best] as number)) {
            best = left;
        }
        if (right < heap.length && before(heap[right] as number, heap[best] as number)) {
            best = right;
        }
        if (best === index) {
            return;
        }
        [heap[index], heap[best]] = [heap[best] as number, heap[index] as number];
        index = best;
    }
}

function push(heap: number[], value: number, before: (a: number, b: number) => boolean): void {
    heap.push(value);
    siftUp(heap, heap.length - 1, before);
}

/** Remove the key at `index`, restoring the heap order around the hole. */
function removeAt(heap: number[], index: number, before: (a: number, b: number) => boolean): number | undefined {
    const value = heap[index];
    const last = heap.pop();
    if (index < heap.length && last !== undefined) {
        heap[index] = last;
        siftUp(heap, index, before);
        siftDown(heap, index, before);
    }
    return value;
}

/** Position and value of the extreme key in a heap, by a full scan. */
function extreme(heap: number[], before: (a: number, b: number) => boolean): number {
    let best = 0;
    for (let index = 1; index < heap.length; index += 1) {
        if (before(heap[index] as number, heap[best] as number)) {
            best = index;
        }
    }
    return best;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { ops?: unknown[] } | null) ?? {};
    const raw = Array.isArray(task.ops) ? task.ops : [];
    const ops: Op[] = raw.filter((op): op is Op => {
        if (!Array.isArray(op)) {
            return false;
        }
        if (op[0] === "insert") {
            return typeof op[1] === "number";
        }
        return op[0] === "delete-median";
    });

    const minBefore = (a: number, b: number): boolean => a < b;
    const maxBefore = (a: number, b: number): boolean => a > b;

    let median: number | null = null;
    const left: number[] = [];
    const right: number[] = [];
    const removed: number[] = [];
    const states = new Map<string, EntityState>();
    let step = 0;

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        if (median !== null) {
            out.push({
                id: "median",
                type: "cell",
                label: `median ${median}`,
                value: median,
                state: states.get("median") ?? "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0, role: "median" },
            });
        }
        left.forEach((value, index) => {
            out.push({
                id: `left-${index}`,
                type: "cell",
                label: String(value),
                value,
                state: states.get(`left-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, role: "min-heap" },
            });
        });
        right.forEach((value, index) => {
            out.push({
                id: `right-${index}`,
                type: "cell",
                label: String(value),
                value,
                state: states.get(`right-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index, role: "max-heap" },
            });
        });
        return out;
    };

    const snap = (message: string, line: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                median: median ?? -1,
                min: left[0] ?? -1,
                max: right[0] ?? -1,
                left: left.length,
                right: right.length,
                removed: [...removed],
            },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap("Empty heap: no median, empty left min-heap and right max-heap.", 0);

    for (const op of ops) {
        if (op[0] === "insert") {
            const value = op[1];
            if (median === null) {
                median = value;
                states.set("median", "swapped");
                yield snap(`Insert ${value} into the empty heap: it becomes the median.`, 1);
            } else if (value <= median) {
                push(left, value, minBefore);
                states.set(`left-${left.indexOf(value)}`, "comparing");
                yield snap(`Insert ${value} ≤ median ${median}: push it on the left min-heap.`, 1);
                if (left.length > right.length) {
                    const promoted = removeAt(left, extreme(left, maxBefore), minBefore) as number;
                    push(right, median, maxBefore);
                    median = promoted;
                    states.set("median", "swapped");
                    yield snap(
                        `Left outgrew the right: promote its maximum ${promoted} and move the old median right.`,
                        2,
                    );
                }
            } else {
                push(right, value, maxBefore);
                states.set(`right-${right.indexOf(value)}`, "comparing");
                yield snap(`Insert ${value} > median ${median}: push it on the right max-heap.`, 1);
                if (right.length > left.length + 1) {
                    const promoted = removeAt(right, extreme(right, minBefore), maxBefore) as number;
                    push(left, median, minBefore);
                    median = promoted;
                    states.set("median", "swapped");
                    yield snap(
                        `Right is two ahead: promote its minimum ${promoted} and move the old median left.`,
                        3,
                    );
                }
            }
        } else if (median === null) {
            yield snap("Delete-median on an empty heap returns nothing.", 4);
        } else {
            const returned = median;
            removed.push(returned);
            states.set("median", "swapped");
            yield snap(`Delete-median returns ${returned}.`, 4);
            if (left.length === 0 && right.length === 0) {
                median = null;
            } else if (right.length > left.length) {
                const promoted = removeAt(right, extreme(right, minBefore), maxBefore) as number;
                states.set("right-0", "comparing");
                median = promoted;
                yield snap(`The right heap was larger: promote its minimum ${promoted}.`, 5);
            } else {
                const promoted = removeAt(left, extreme(left, maxBefore), minBefore) as number;
                states.set("left-0", "comparing");
                median = promoted;
                yield snap(`The heaps were balanced: promote the left maximum ${promoted}.`, 6);
            }
        }
    }

    yield snap(
        `Done: removed [${removed.join(", ")}]; median ${median === null ? "undefined" : median}, min ${left[0] ?? "–"}, max ${right[0] ?? "–"}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "min-max-median-heap",
    name: "Min-Max-Median Heap",
    category: "data-structures",
    complexity: { time: "O(1) find, O(n) update", space: "O(n)" },
    defaultInput: {
        ops: [
            ["insert", 7],
            ["insert", 3],
            ["insert", 9],
            ["insert", 1],
            ["insert", 5],
            ["delete-median"],
            ["insert", 8],
            ["delete-median"],
            ["delete-median"],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: median at the root, a min-heap of smaller keys on the left, a max-heap of larger keys on the right",
        "insert x: the first key becomes the median; else push x left when x ≤ median, right otherwise",
        "if the left heap outgrew the right: promote its maximum and move the median to the right heap",
        "if the right heap is two ahead: promote its maximum and move the median to the left heap",
        "delete-median: remove and return the root, which is the lower median",
        "when the right heap is larger: promote its maximum to the root",
        "otherwise: promote the minimum of the left heap to the root",
        "done: report every removed median, the final median, minimum, and maximum",
    ],
    education: {
        intuition:
            "Splitting the keys around the median turns median, minimum, and maximum queries into reads of three roots. The left min-heap holds everything below the median, so its root is the minimum. The right max-heap holds everything above it, so its root is the maximum. Balancing the two keeps the root exactly at the middle of the sorted order.",
        invariants: [
            "Every left key is at most the median, and every right key is at least it.",
            "The right heap has either the same number of keys as the left heap or exactly one more.",
            "The root is the lower median of all stored keys.",
        ],
        correctness:
            "With L keys on the left and R on the right, the root has rank L+1 in sorted order. The invariant R = L or R = L+1 places that rank at the lower median. An insert can push the imbalance one step past the invariant, and the single promotion restores it while preserving the ordering, because the promoted key is the boundary of its heap. Delete-median removes the root and promotes the boundary key of the side that keeps the invariant, which is exactly the next lower median.",
        complexityRationale:
            "The roots are read in constant time. Finding the boundary key of a heap needs a scan of that heap, O(n) in this classroom model, and the heap fix-up after the removal is O(log n). The heaps together store n keys, so space is O(n).",
        uses: [
            "Running median with quick access to the extremes",
            "Robust statistics that need the middle and the range at once",
            "Load balancing where the median split is the operating point",
        ],
        references: [
            "Atkinson, Sack, Santoro, and Strothotte, 'Min-Max Heaps and Generalized Priority Queues', Communications of the ACM, 1986",
            "Ding and Ye, 'The Min-Max-Median Heap', 2003",
        ],
        workedExample:
            "Insert 7: median 7. Insert 3: left. Insert 9: right. Insert 1: left, which outgrows the right, so the left maximum 3 becomes the median and 7 moves right. The roots are median 3, min 1, max 9. Delete-median returns 3, and because the heaps were balanced the left minimum 1 is promoted, leaving median 1, min 5, max 9.",
    },
};

export default module;
