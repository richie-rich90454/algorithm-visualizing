/**
 * online-median.ts – Online Median (Two Heaps)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Streaming values arrive one at a time and after every prefix we want the
 * median. Two heaps make that cheap: a max-heap `low` holds the smaller half
 * and a min-heap `high` holds the larger half. A new value joins `low` when it
 * is at most the current `low` maximum, otherwise `high`. Keeping the sizes
 * balanced – equal, or `low` one larger – makes the median either the top of
 * `low` (odd count) or the mean of both tops (even count).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) per value – heap insertion plus a constant number of moves
 *   Space: O(n) for the two heaps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars in `low` are PINK (highlight); bars in `high` are YELLOW (comparing).
 *   - The value just read is RED (active).
 *   - The median element(s) turn GREEN (pivot); unread values stay GREY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Median after every prefix, not just once at the end.
 *   - `low` never has more than one extra element.
 *   - Equal values are handled by the heap comparisons alone.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    value: number;
    index: number;
}

function pushMax(heap: Entry[], entry: Entry): void {
    heap.push(entry);
    let i = heap.length - 1;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if ((heap[parent] as Entry).value >= (heap[i] as Entry).value) break;
        [heap[parent], heap[i]] = [heap[i] as Entry, heap[parent] as Entry];
        i = parent;
    }
}

function popMax(heap: Entry[]): Entry | undefined {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last !== undefined) {
        heap[0] = last;
        let i = 0;
        for (;;) {
            const left = 2 * i + 1;
            const right = 2 * i + 2;
            let largest = i;
            if (left < heap.length && (heap[left] as Entry).value > (heap[largest] as Entry).value)
                largest = left;
            if (
                right < heap.length &&
                (heap[right] as Entry).value > (heap[largest] as Entry).value
            )
                largest = right;
            if (largest === i) break;
            [heap[largest], heap[i]] = [heap[i] as Entry, heap[largest] as Entry];
            i = largest;
        }
    }
    return top;
}

function pushMin(heap: Entry[], entry: Entry): void {
    heap.push(entry);
    let i = heap.length - 1;
    while (i > 0) {
        const parent = (i - 1) >> 1;
        if ((heap[parent] as Entry).value <= (heap[i] as Entry).value) break;
        [heap[parent], heap[i]] = [heap[i] as Entry, heap[parent] as Entry];
        i = parent;
    }
}

function popMin(heap: Entry[]): Entry | undefined {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last !== undefined) {
        heap[0] = last;
        let i = 0;
        for (;;) {
            const left = 2 * i + 1;
            const right = 2 * i + 2;
            let smallest = i;
            if (left < heap.length && (heap[left] as Entry).value < (heap[smallest] as Entry).value)
                smallest = left;
            if (
                right < heap.length &&
                (heap[right] as Entry).value < (heap[smallest] as Entry).value
            )
                smallest = right;
            if (smallest === i) break;
            [heap[smallest], heap[i]] = [heap[i] as Entry, heap[smallest] as Entry];
            i = smallest;
        }
    }
    return top;
}

function medianOf(low: Entry[], high: Entry[]): number {
    if (low.length === 0) return Number.NaN;
    if (low.length > high.length) return (low[0] as Entry).value;
    return ((low[0] as Entry).value + (high[0] as Entry).value) / 2;
}

/** Median after every prefix of the stream. */
export function onlineMedians(stream: number[]): number[] {
    const low: Entry[] = [];
    const high: Entry[] = [];
    const out: number[] = [];
    for (let i = 0; i < stream.length; i += 1) {
        const x = stream[i] as number;
        if (low.length === 0 || x <= (low[0] as Entry).value) pushMax(low, { value: x, index: i });
        else pushMin(high, { value: x, index: i });
        if (low.length > high.length + 1) {
            const moved = popMax(low);
            if (moved) pushMin(high, moved);
        } else if (high.length > low.length) {
            const moved = popMin(high);
            if (moved) pushMax(low, moved);
        }
        out.push(medianOf(low, high));
    }
    return out;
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
    const task = (input as { stream?: number[] } | null) ?? {};
    const stream = Array.isArray(task.stream)
        ? [...(task.stream as number[])]
        : [5, 2, 9, 1, 7, 3, 8, 4];
    const low: Entry[] = [];
    const high: Entry[] = [];
    const medians: number[] = [];
    let step = 0;

    const emit = (
        read: number,
        current: number,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(stream, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                read,
                current,
                lowSize: low.length,
                highSize: high.length,
                median: medians.length > 0 ? (medians[medians.length - 1] as number) : Number.NaN,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const membershipStates = (current: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const e of low) states.set(e.index, "highlight");
        for (const e of high) states.set(e.index, "comparing");
        if (current >= 0) states.set(current, "active");
        return states;
    };

    yield emit(0, -1, new Map(), "Start with an empty max-heap low and min-heap high.", 0);

    for (let i = 0; i < stream.length; i += 1) {
        const x = stream[i] as number;
        yield emit(i + 1, i, membershipStates(i), `Read ${x} from the stream.`, 1, { value: x });

        if (low.length === 0 || x <= (low[0] as Entry).value) pushMax(low, { value: x, index: i });
        else pushMin(high, { value: x, index: i });
        yield emit(
            i + 1,
            i,
            membershipStates(i),
            `Push ${x} into ${low.some((e) => e.index === i) ? "low" : "high"}.`,
            2,
            {
                value: x,
            },
        );

        let rebalanced = false;
        if (low.length > high.length + 1) {
            const moved = popMax(low);
            if (moved) pushMin(high, moved);
            rebalanced = true;
        } else if (high.length > low.length) {
            const moved = popMin(high);
            if (moved) pushMax(low, moved);
            rebalanced = true;
        }
        if (rebalanced) {
            yield emit(
                i + 1,
                i,
                membershipStates(i),
                "Sizes diverged – move one top between the heaps.",
                3,
                {
                    value: x,
                },
            );
        }

        yield emit(
            i + 1,
            i,
            membershipStates(i),
            `Invariant holds: |low| = ${low.length}, |high| = ${high.length}.`,
            4,
            { value: x },
        );

        const median = medianOf(low, high);
        medians.push(median);
        const medianStates = membershipStates(i);
        if (low.length > 0) medianStates.set((low[0] as Entry).index, "pivot");
        if (low.length === high.length && high.length > 0)
            medianStates.set((high[0] as Entry).index, "pivot");
        yield emit(i + 1, i, medianStates, `Median of the first ${i + 1} values is ${median}.`, 4, {
            value: x,
            median,
        });
    }

    yield emit(
        stream.length,
        -1,
        new Map(stream.map((_, index) => [index, "visited"] as [number, EntityState])),
        `Recorded ${medians.length} prefix medians: [${medians.join(", ")}].`,
        4,
        { medians: medians.join(",") },
    );
    yield emit(
        stream.length,
        -1,
        new Map(stream.map((_, index) => [index, "visited"] as [number, EntityState])),
        "Done: every prefix median has been reported.",
        5,
        { medians: medians.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "online-median",
    name: "Online Median (Two Heaps)",
    category: "searching",
    complexity: { time: "O(log n) per value", space: "O(n)" },
    defaultInput: { stream: [5, 2, 9, 1, 7, 3, 8, 4] },
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty max-heap low and min-heap high",
        "read the next value x from the stream",
        "push x into low if x ≤ max(low) (or low is empty), else into high",
        "rebalance: move the top of the larger heap to the other heap",
        "keep |low| = |high| or |low| = |high| + 1; the median is max(low) for an odd count, else the mean of both tops, recorded after each prefix",
        "done: all prefix medians reported",
    ],
    education: {
        intuition:
            "Split the values seen so far into a smaller half and a larger half. The boundary between the halves is exactly where the median lives. A max-heap exposes the largest of the smaller half and a min-heap exposes the smallest of the larger half, so the median is one peek – or the average of the two peeks when the halves are equal.",
        invariants: [
            "Every value in low is ≤ every value in high.",
            "|low| = |high| or |low| = |high| + 1.",
            "low is a max-heap and high is a min-heap.",
        ],
        correctness:
            "Insertion keeps the value order between the heaps because x joins low only when it is at most low's maximum. The rebalance moves only a heap top, which preserves both order and the size invariant. With the sizes balanced, the median of an odd prefix is low's maximum and the median of an even prefix is the mean of the two tops, exactly the definition of median.",
        complexityRationale:
            "Each value causes one heap insertion and at most one removal plus insertion, all O(log n). The heaps together store n entries, so space is O(n).",
        uses: [
            "Running statistics over a data stream",
            "Robust central-tendency tracking in monitoring dashboards",
            "Two-heap partitioning as a template for order statistics",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 9 (medians and order statistics)",
            "Sedgewick and Wayne, Algorithms, Section 2.4 (priority queues)",
        ],
        workedExample:
            "Stream [5, 2, 9, 1]. After 5 the median is 5. Adding 2 gives low = {5, 2}; rebalancing moves 5 to high, so the median is (2+5)/2 = 3.5. Adding 9 puts it in high, then high's minimum 5 moves back to low, giving median 5. Adding 1 goes into low; low now has three entries, so its maximum 5 moves to high and the median is (2+5)/2 = 3.5.",
    },
};

export default module;
