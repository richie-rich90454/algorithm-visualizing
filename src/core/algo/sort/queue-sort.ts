/**
 * queue-sort.ts – Queue Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Queue sort is selection sort performed with a single FIFO queue. All values
 * sit in the queue in their current order. To pick the next output value the
 * algorithm scans the whole queue once: it dequeues each value, remembers the
 * smallest one and its position in the scan, and enqueues the value again.
 * After the scan the queue is back in its original rotation, so rotating it
 * until the minimum reaches the front exposes the next value to emit.
 *
 * The point is not speed – it is the discipline. No index may be read or
 * written except through the two ends of a queue, which makes the algorithm a
 * clean model of FIFO-only computation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) – n shrinking scans of the queue, each O(n)
 *   Space: O(n) for the queue and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The emitted prefix is GREEN (sorted) and never moves again.
 *   - The value being scanned is YELLOW (comparing).
 *   - The current minimum is PINK (highlight).
 *   - The queue front after rotation is the next value to emit.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Uses only enqueue, dequeue, and front-inspection operations.
 *   - The multiset of queued values never changes during a scan.
 *   - Duplicates are fine: the first occurrence of the minimum is chosen.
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

/**
 * Pure queue-sort reference: repeatedly scan the queue for its minimum,
 * rotate it to the front, and emit it.
 */
export function queueSortValues(values: number[]): number[] {
    const queue = [...values];
    const output: number[] = [];
    while (queue.length > 0) {
        const size = queue.length;
        let minValue = Infinity;
        let minPosition = 0;
        for (let i = 0; i < size; i += 1) {
            const x = queue.shift() as number;
            if (x < minValue) {
                minValue = x;
                minPosition = i;
            }
            queue.push(x);
        }
        for (let r = 0; r < minPosition; r += 1) {
            queue.push(queue.shift() as number);
        }
        output.push(queue.shift() as number);
    }
    return output;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [4, 1, 3, 2];
    const queue = [...values];
    const output: number[] = [];
    let step = 0;
    let comparisons = 0;
    let rotations = 0;

    const makeView = (queueStates: Map<number, EntityState> = new Map()): VisualEntity[] => {
        const states = new Map<number, EntityState>();
        output.forEach((_, index) => states.set(index, "sorted"));
        for (const [index, state] of queueStates) states.set(output.length + index, state);
        return makeBars([...output, ...queue], states);
    };

    yield {
        stepNumber: step,
        entities: makeBars(values),
        edges: [],
        description: "Values enter a FIFO queue; only its two ends may be touched.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, rotations, remaining: queue.length },
    };
    step += 1;

    while (queue.length > 0) {
        yield {
            stepNumber: step,
            entities: makeView(
                new Map(queue.map((_, index) => [index, "highlight" as EntityState])),
            ),
            edges: [],
            description: `Queue holds ${queue.length} value(s); scanning for the minimum.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, rotations, remaining: queue.length },
        };
        step += 1;

        const size = queue.length;
        let minValue = Infinity;
        let minPosition = 0;
        for (let i = 0; i < size; i += 1) {
            const x = queue.shift() as number;
            if (x < minValue) {
                minValue = x;
                minPosition = i;
            }
            queue.push(x);
            comparisons += 1;
            yield {
                stepNumber: step,
                entities: makeView(
                    new Map<number, EntityState>([
                        [size - 1, "comparing"],
                        [minPosition, "highlight"],
                    ]),
                ),
                edges: [],
                description: `Dequeued ${x}; the smallest seen so far is ${minValue}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, rotations, remaining: queue.length, min: minValue },
            };
            step += 1;
        }

        for (let r = 0; r < minPosition; r += 1) {
            queue.push(queue.shift() as number);
            rotations += 1;
        }
        yield {
            stepNumber: step,
            entities: makeView(new Map([[0, "comparing" as EntityState]])),
            edges: [],
            description: `Rotated ${minPosition} time(s); ${minValue} is now at the front.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, rotations, remaining: queue.length, min: minValue },
        };
        step += 1;

        const emitted = queue.shift() as number;
        output.push(emitted);
        yield {
            stepNumber: step,
            entities: makeView(new Map([[0, "highlight" as EntityState]])),
            edges: [],
            description: `Dequeued ${emitted} into the sorted output.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { comparisons, rotations, remaining: queue.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            output,
            new Map(output.map((_, index) => [index, "sorted" as EntityState])),
        ),
        edges: [],
        description: `Queue drained: [${output.join(", ")}] is in nondecreasing order.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { comparisons, rotations, remaining: 0 },
    };
}

const module: AlgorithmModule = {
    id: "queue-sort",
    name: "Queue Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [4, 1, 3, 2],
    visualType: "array",
    run,
    pseudocode: [
        "start: copy the values into a FIFO queue Q and empty output O",
        "while Q is not empty: find the minimum of Q",
        "scan |Q| elements: x ← dequeue(Q); remember the minimum; enqueue(Q, x)",
        "rotate Q until the minimum reaches the front",
        "dequeue the minimum and append it to O",
        "done: O holds the values in nondecreasing order",
    ],
    education: {
        intuition:
            "A queue can only hand back the oldest item, so the smallest value has to be discovered by inspecting the whole queue and then rotated to the front. Repeating that scan emits values in sorted order while using nothing but enqueue and dequeue.",
        invariants: [
            "The output prefix is sorted and contains the smallest emitted values.",
            "One full scan leaves the queue in its original rotation.",
            "Every queued value is enqueued exactly once per scan.",
        ],
        correctness:
            "A complete scan examines every queued value, so the recorded minimum is the true minimum of the queue. Rotating by its scan position brings it to the front without changing the cyclic order, and dequeuing it appends the next smallest remaining value to the output. Induction on the queue size yields a fully sorted output.",
        complexityRationale:
            "The first scan touches n values, the next n-1, and so on, for n(n+1)/2 operations, which is O(n²). The queue and output together hold n values, so space is O(n).",
        uses: [
            "Modeling algorithms restricted to FIFO storage",
            "Teaching why a queue alone is a weak sorting device",
            "Scheduling and buffering examples where order matters",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 1, Section 2.2.1 (queues)",
            "Sedgewick and Wayne, Algorithms, Section 1.3 (FIFO queues)",
        ],
        workedExample:
            "For [4, 1, 3, 2] the first scan finds 1 at scan position 1; one rotation puts it at the front and it is emitted. The remaining queue [3, 2, 4] next yields 2, then 3, then 4, giving [1, 2, 3, 4].",
    },
};

export default module;
