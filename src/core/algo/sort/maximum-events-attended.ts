/**
 * maximum-events-attended.ts - Maximum Events That Can Be Attended
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each event spans an inclusive range of days and you may attend at most one
 * event per day. To maximize the count, sweep the days in order with a
 * min-heap of end days: add every event that has already started, throw away
 * the ones that have already ended, and attend the event that ends soonest.
 * Attending the earliest deadline leaves the most room for everything else,
 * which is the classic exchange argument for interval scheduling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - the sort plus one heap operation per event
 *   Space: O(n) for the heap and the event list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Events waiting in the heap are ORANGE (active).
 *   - The event attended on this day turns GREEN (sorted).
 *   - The event just added or chosen is PINK (highlight).
 *   - Events that expired unattended turn GREY (unvisited).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[][] = [
    [1, 2],
    [1, 2],
    [2, 3],
    [2, 3],
];

type Interval = [number, number];

function normalize(input: unknown): Interval[] {
    if (!Array.isArray(input))
        return DEFAULT_INPUT.map((pair) => [pair[0] as number, pair[1] as number]);
    const out: Interval[] = [];
    for (const item of input) {
        if (!Array.isArray(item)) continue;
        const start = item[0];
        const end = item[1];
        if (typeof start !== "number" || typeof end !== "number") continue;
        if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
        const s = Math.trunc(start);
        const e = Math.trunc(end);
        if (e >= s) out.push([s, e]);
    }
    return out;
}

function makeBars(
    events: Interval[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return events.map(([start, end], index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${start}-${end}`,
        value: end,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, start, end },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const events = normalize(input);
    const total = events.length;

    let step = 0;
    let attended = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(events, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { attended, day: 0, heapSize: 0, ...extra },
    });

    yield frame(new Map(), `Start with ${total} events and an empty deadline heap.`, 0);
    step += 1;

    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    yield frame(
        new Map<number, EntityState>(
            events.map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
        "Events are ordered by start day, then by end day.",
        1,
    );
    step += 1;

    let day = events.length > 0 ? (events[0] as Interval)[0] : 0;
    yield frame(new Map(), `The sweep begins on day ${day}.`, 2, { day });
    step += 1;

    const heap: number[] = [];
    const attendedSet = new Set<number>();
    const expiredSet = new Set<number>();

    const before = (a: number, b: number): boolean => {
        const ea = events[a] as Interval;
        const eb = events[b] as Interval;
        return ea[1] < eb[1] || (ea[1] === eb[1] && ea[0] < eb[0]);
    };
    const push = (index: number): void => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (!before(heap[child] as number, heap[parent] as number)) break;
            const held = heap[parent] as number;
            heap[parent] = heap[child] as number;
            heap[child] = held;
            child = parent;
        }
    };
    const pop = (): number | undefined => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length > 0 && last !== undefined) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = 2 * parent + 1;
                const right = left + 1;
                let best = parent;
                if (left < heap.length && before(heap[left] as number, heap[best] as number))
                    best = left;
                if (right < heap.length && before(heap[right] as number, heap[best] as number))
                    best = right;
                if (best === parent) break;
                const held = heap[parent] as number;
                heap[parent] = heap[best] as number;
                heap[best] = held;
                parent = best;
            }
        }
        return top;
    };
    const states = (highlighted: number[] = []): Map<number, EntityState> => {
        const map = new Map<number, EntityState>();
        events.forEach((_, index) => {
            if (attendedSet.has(index)) map.set(index, "sorted");
            else if (expiredSet.has(index)) map.set(index, "unvisited");
            else if (heap.includes(index)) map.set(index, "active");
            else map.set(index, "idle");
        });
        for (const index of highlighted) map.set(index, "highlight");
        return map;
    };

    let next = 0;
    while (next < events.length || heap.length > 0) {
        const added: number[] = [];
        while (next < events.length && (events[next] as Interval)[0] <= day) {
            push(next);
            added.push(next);
            next += 1;
        }
        yield frame(
            states(added),
            added.length > 0
                ? `Day ${day}: add ${added.length} event(s) that have started.`
                : `Day ${day}: no event starts now.`,
            3,
            { day, heapSize: heap.length, added: added.length },
        );
        step += 1;

        const discarded: number[] = [];
        while (heap.length > 0 && (events[heap[0] as number] as Interval)[1] < day) {
            const gone = pop() as number;
            discarded.push(gone);
            expiredSet.add(gone);
        }
        yield frame(
            states(),
            discarded.length > 0
                ? `Day ${day}: discard ${discarded.length} event(s) whose deadline passed.`
                : `Day ${day}: every waiting event is still open.`,
            4,
            { day, heapSize: heap.length, discarded: discarded.length },
        );
        step += 1;

        let chosen = -1;
        if (heap.length > 0) {
            chosen = pop() as number;
            attendedSet.add(chosen);
            attended += 1;
        }
        yield frame(
            chosen >= 0 ? states([chosen]) : states(),
            chosen >= 0
                ? `Day ${day}: attend the event ending on ${(events[chosen] as Interval)[1]}.`
                : `Day ${day}: nothing to attend.`,
            5,
            { day, heapSize: heap.length, attended },
        );
        step += 1;

        day += 1;
        if (heap.length === 0 && next < events.length && day < (events[next] as Interval)[0]) {
            day = (events[next] as Interval)[0];
        }
        yield frame(states(), `Advance to day ${day}.`, 6, { day, heapSize: heap.length });
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(
            events.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: ${attended} events can be attended.`,
        7,
        { day, attended },
    );
}

const module: AlgorithmModule = {
    id: "maximum-events-attended",
    name: "Maximum Events That Can Be Attended",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the events and an empty min-heap of end days",
        "sort the events by start day",
        "set the current day to the earliest start",
        "push every event that starts on or before the current day",
        "discard events whose end day is already past",
        "if the heap is not empty, attend one event and count it",
        "advance the day, or jump to the next start when idle",
        "done: report the maximum number of events attended",
    ],
    education: {
        intuition:
            "On any given day, several events may be available. Attending the one that ends soonest can only help, because it is the most urgent and the others stay available longer. A min-heap of end days makes that choice cheap while a day-by-day sweep decides which events have arrived.",
        invariants: [
            "The heap contains exactly the started events that have not ended and have not been attended.",
            "Every attended event was assigned a distinct day inside its range.",
            "attended is the size of a valid schedule for the days processed so far.",
        ],
        correctness:
            "Exchange argument: suppose an optimal schedule attends event b on the current day while the greedy choice is event a with end(a) <= end(b). Swapping a into that day and b into a's slot keeps both events inside their ranges, because a ends no later than b and starts no later than the current day. Repeating the swap turns any optimal schedule into one that agrees with the greedy choice, so greedy is optimal.",
        complexityRationale:
            "Sorting costs O(n log n). Each event is pushed once and popped at most once, and the sweep performs O(n) heap operations of O(log n), so the total is O(n log n). The heap holds at most n events, giving O(n) space.",
        uses: [
            "Booking the most talks or jobs when each occupies one day",
            "Allocating single-unit resources with release and deadline windows",
            "Teaching exchange arguments for deadline-based greedy rules",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (interval scheduling)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "For events [1,2], [1,2], [2,3], [2,3] the sweep attends an ending-2 event on day 1, the other ending-2 event on day 2, and an ending-3 event on day 3, for a total of 3.",
    },
};

export default module;
