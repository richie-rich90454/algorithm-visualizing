/**
 * smallest-range-covering-elements-from-k-lists.ts - Smallest Range Covering Elements from K Lists
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given k sorted lists, find the narrowest value range [lo, hi] that contains
 * at least one element from every list.
 *
 * A min-heap holds the current element of each list. The smallest element is
 * the left end of the current window and the largest element tracked so far is
 * the right end. Popping the smallest element makes a candidate window; if it
 * is narrower than the best one, it is recorded. The list that supplied the
 * popped element advances by one, and its next value joins the heap. When that
 * list runs out, no window can be narrowed further and the search stops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log k) - n elements, each pushed and popped once
 *   Space: O(k) for the heap plus O(n) for the flattened display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Elements currently in the heap are PINK (highlight).
 *   - The popped minimum is YELLOW (comparing).
 *   - The current maximum is PURPLE (pivot).
 *   - Elements inside the best range turn GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The window's left end is always the heap minimum.
 *   - The best range is only replaced by a strictly narrower one, which keeps
 *     the output deterministic.
 *   - An empty list makes a covering range impossible; the result is [0, 0].
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[][] = [
    [4, 10, 15, 24, 26],
    [0, 9, 12, 20],
    [5, 18, 22, 30],
];

interface Entry {
    value: number;
    list: number;
    index: number;
}

function normalize(input: unknown): number[][] {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const lists: number[][] = [];
    for (const item of source) {
        if (Array.isArray(item)) {
            lists.push(
                item
                    .map((value) => Number(value))
                    .filter((value) => Number.isFinite(value))
                    .map((value) => Math.trunc(value))
                    .sort((a, b) => a - b),
            );
        }
    }
    return lists;
}

function compare(a: Entry, b: Entry): number {
    return a.value - b.value || a.list - b.list || a.index - b.index;
}

function makeBars(flat: Entry[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return flat.map((entry, position) => ({
        id: `bar-${position}`,
        type: "bar" as const,
        label: String(entry.value),
        value: entry.value,
        state: states.get(position) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { position, list: entry.list, index: entry.index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const lists = normalize(input);
    const flat: Entry[] = [];
    lists.forEach((items, list) => {
        items.forEach((value, index) => flat.push({ value, list, index }));
    });

    const positionOf = new Map<string, number>();
    flat.forEach((entry, position) => positionOf.set(`${entry.list}:${entry.index}`, position));

    let step = 0;
    let bestLo = 0;
    let bestHi = 0;
    let currentMax = 0;
    const heap: Entry[] = [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(flat, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            lo: bestLo,
            hi: bestHi,
            width: bestHi - bestLo,
            max: currentMax,
            heapSize: heap.length,
            ...extra,
        },
    });

    const push = (entry: Entry): void => {
        heap.push(entry);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (compare(heap[parent] as Entry, heap[child] as Entry) <= 0) break;
            const swap = heap[parent] as Entry;
            heap[parent] = heap[child] as Entry;
            heap[child] = swap;
            child = parent;
        }
    };

    const pop = (): Entry => {
        const top = heap[0] as Entry;
        const last = heap.pop() as Entry;
        if (heap.length > 0) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = 2 * parent + 1;
                const right = 2 * parent + 2;
                let smallest = parent;
                if (left < heap.length && compare(heap[left] as Entry, heap[smallest] as Entry) < 0)
                    smallest = left;
                if (
                    right < heap.length &&
                    compare(heap[right] as Entry, heap[smallest] as Entry) < 0
                )
                    smallest = right;
                if (smallest === parent) break;
                const swap = heap[parent] as Entry;
                heap[parent] = heap[smallest] as Entry;
                heap[smallest] = swap;
                parent = smallest;
            }
        }
        return top;
    };

    const heapStates = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const entry of heap) {
            const position = positionOf.get(`${entry.list}:${entry.index}`);
            if (position !== undefined) states.set(position, "highlight");
        }
        for (const [position, state] of extra) states.set(position, state);
        return states;
    };

    yield frame(new Map(), "Smallest range across k sorted lists.", 0);
    step += 1;

    if (lists.length === 0 || lists.some((items) => items.length === 0)) {
        yield frame(
            new Map(),
            "An empty list cannot be covered, so the range is reported as [0, 0].",
            6,
            { resultLo: 0, resultHi: 0 },
        );
        return;
    }

    for (let list = 0; list < lists.length; list += 1) {
        const first = (lists[list] as number[])[0] as number;
        push({ value: first, list, index: 0 });
        currentMax = Math.max(currentMax, first);
    }
    bestLo = heap.length > 0 ? (heap[0] as Entry).value : 0;
    bestHi = currentMax;
    yield frame(
        heapStates(),
        `Heap seeded with the first element of each list; range [${bestLo}, ${bestHi}].`,
        1,
    );
    step += 1;

    for (;;) {
        const popped = pop();
        const position = positionOf.get(`${popped.list}:${popped.index}`);
        const poppedStates = heapStates(
            position === undefined ? new Map() : new Map([[position, "comparing"]]),
        );
        let maxEntry: Entry | undefined;
        for (const entry of heap) {
            if (!maxEntry || compare(entry, maxEntry) > 0) maxEntry = entry;
        }
        if (maxEntry) {
            const maxPosition = positionOf.get(`${maxEntry.list}:${maxEntry.index}`);
            if (maxPosition !== undefined) poppedStates.set(maxPosition, "pivot");
        }
        yield frame(
            poppedStates,
            `Popped ${popped.value} from list ${popped.list}; candidate width ${currentMax - popped.value}.`,
            2,
            { popped: popped.value },
        );
        step += 1;

        if (currentMax - popped.value < bestHi - bestLo) {
            bestLo = popped.value;
            bestHi = currentMax;
            const improved = new Map<number, EntityState>(poppedStates);
            if (position !== undefined) improved.set(position, "sorted");
            yield frame(
                improved,
                `New best range [${bestLo}, ${bestHi}] with width ${bestHi - bestLo}.`,
                3,
                {
                    candidate: bestHi - bestLo,
                },
            );
            step += 1;
        }

        const nextIndex = popped.index + 1;
        if (nextIndex >= (lists[popped.list] as number[]).length) {
            yield frame(
                heapStates(),
                `List ${popped.list} is exhausted; no narrower range can exist.`,
                4,
            );
            step += 1;
            break;
        }

        yield frame(heapStates(), `Advancing list ${popped.list} to index ${nextIndex}.`, 4);
        step += 1;

        const nextValue = (lists[popped.list] as number[])[nextIndex] as number;
        push({ value: nextValue, list: popped.list, index: nextIndex });
        currentMax = Math.max(currentMax, nextValue);
        yield frame(heapStates(), `Pushed ${nextValue}; the maximum is now ${currentMax}.`, 5);
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    flat.forEach((entry, position) => {
        if (entry.value >= bestLo && entry.value <= bestHi) finalStates.set(position, "sorted");
    });
    yield frame(finalStates, `Done: the smallest covering range is [${bestLo}, ${bestHi}].`, 6, {
        resultLo: bestLo,
        resultHi: bestHi,
    });
}

const module: AlgorithmModule = {
    id: "smallest-range-covering-elements-from-k-lists",
    name: "Smallest Range Covering Elements from K Lists",
    category: "sorting",
    complexity: { time: "O(n log k)", space: "O(n + k)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with k sorted lists",
        "put the first element of each list into a min-heap and track the current maximum",
        "pop the smallest element; its distance to the maximum is a candidate range",
        "if the candidate is smaller than the best range, record it",
        "advance in the list that held the popped element; if it is exhausted, stop",
        "push the next element and update the maximum",
        "done: report the smallest range",
    ],
    education: {
        intuition:
            "Every window that covers all lists can be tightened until its left end is some element and its right end is the largest element currently in play. The heap keeps exactly one element per list, so its minimum is the left end and the tracked maximum is the right end. Advancing the list of the minimum slides the window right without ever losing coverage.",
        invariants: [
            "The heap contains one element from every list.",
            "currentMax is the largest value in the heap, so [heap minimum, currentMax] covers every list.",
            "The best range is the narrowest candidate seen so far.",
        ],
        correctness:
            "Each candidate window covers all lists because the heap holds one element from each. If the current window is not optimal, any narrower covering window must start to the right of the current minimum, so advancing that list cannot miss it. When a list is exhausted, every remaining window starts at or after its last element and is at least as wide, so stopping is safe.",
        complexityRationale:
            "There are n elements total; each is pushed once and popped once, and each heap operation costs O(log k). CurrentMax is updated in O(1). The heap uses O(k) space and the display copy O(n).",
        uses: [
            "Finding a common value window across multiple sorted sources",
            "Log and event correlation across streams",
            "Teaching sliding windows over k sequences",
        ],
        references: [
            "LeetCode 632, Smallest Range Covering Elements from K Lists",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 6 (priority queues)",
        ],
        workedExample:
            "For [[4,10,15,24,26],[0,9,12,20],[5,18,22,30]] the initial window is [0, 26]. Advancing the first list eventually reaches [20, 24]: 20 comes from the second list and 22 and 24 from the first and second, while the third list contributes 22, so [20, 24] covers every list with width 4.",
    },
};

export default module;
