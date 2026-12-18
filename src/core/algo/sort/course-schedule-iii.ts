/**
 * course-schedule-iii.ts - Course Schedule III
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each course has a duration and a last day on which it must finish. We want
 * the largest number of courses that can be taken one after another.
 *
 * The greedy works on courses sorted by last day. Every course is pushed onto
 * a max-heap of durations and added to the running load. If the load now
 * exceeds the current last day, the longest course in the heap is dropped -
 * the one that hurts the most - and the load shrinks by that duration. The
 * heap size is always the best count achievable with the courses seen so far.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one sort plus one heap operation per course
 *   Space: O(n) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The course being considered is YELLOW (comparing).
 *   - Courses currently kept in the heap are PINK (highlight).
 *   - The course evicted from the heap flashes RED (swapped).
 *   - The final kept set is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A course whose duration exceeds its last day is added and then evicted,
 *     so it contributes nothing.
 *   - Keeping shorter courses instead of a longer one never hurts, because
 *     all kept courses share the same deadlines seen so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[][] = [
    [100, 200],
    [200, 1300],
    [1000, 1250],
    [2000, 3200],
];

function normalize(input: unknown): number[][] {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const courses: number[][] = [];
    for (const item of source) {
        if (Array.isArray(item) && item.length >= 2) {
            const duration = Number(item[0]);
            const lastDay = Number(item[1]);
            if (Number.isFinite(duration) && Number.isFinite(lastDay)) {
                courses.push([Math.trunc(duration), Math.trunc(lastDay)]);
            }
        }
    }
    return courses;
}

function makeBars(
    courses: number[][],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return courses.map(([duration, lastDay], index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${duration ?? 0}/${lastDay ?? 0}`,
        value: duration ?? 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, duration: duration ?? 0, lastDay: lastDay ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const courses = normalize(input);

    let step = 0;
    let load = 0;
    const heap: number[] = [];

    const durationOf = (index: number): number => courses[index]?.[0] ?? 0;

    const push = (index: number): void => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (durationOf(heap[parent] as number) >= durationOf(heap[child] as number)) break;
            const swap = heap[parent] as number;
            heap[parent] = heap[child] as number;
            heap[child] = swap;
            child = parent;
        }
    };

    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop() as number;
        if (heap.length > 0) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = 2 * parent + 1;
                const right = 2 * parent + 2;
                let largest = parent;
                if (
                    left < heap.length &&
                    durationOf(heap[left] as number) > durationOf(heap[largest] as number)
                ) {
                    largest = left;
                }
                if (
                    right < heap.length &&
                    durationOf(heap[right] as number) > durationOf(heap[largest] as number)
                ) {
                    largest = right;
                }
                if (largest === parent) break;
                const swap = heap[parent] as number;
                heap[parent] = heap[largest] as number;
                heap[largest] = swap;
                parent = largest;
            }
        }
        return top;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(courses, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { load, kept: heap.length, ...extra },
    });

    const heapStates = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of heap) states.set(index, "highlight");
        for (const [index, state] of extra) states.set(index, state);
        return states;
    };

    yield frame(new Map(), "Course Schedule III: each bar shows duration/last day.", 0);
    step += 1;

    courses.sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0));
    yield frame(
        new Map<number, EntityState>(
            courses.map((_, index): [number, EntityState] => [index, "highlight"]),
        ),
        "Sorted by last day, so the tightest deadline comes first.",
        1,
    );
    step += 1;

    for (let index = 0; index < courses.length; index += 1) {
        const [duration, lastDay] = courses[index] as [number, number];
        push(index);
        load += duration;

        yield frame(
            heapStates(new Map([[index, "comparing"]])),
            `Taking course ${duration} at day ${lastDay}; load is ${load}.`,
            2,
            { index },
        );
        step += 1;

        yield frame(
            heapStates(new Map([[index, "comparing"]])),
            `Check: load ${load} against last day ${lastDay}.`,
            3,
            { index },
        );
        step += 1;

        if (load > lastDay) {
            const evicted = pop();
            const evictedDuration = durationOf(evicted);
            load -= evictedDuration;
            yield frame(
                heapStates(new Map([[evicted, "swapped"]])),
                `Overbooked: dropping the longest course (${evictedDuration}); load falls to ${load}.`,
                4,
                { index, evicted },
            );
            step += 1;
        }
    }

    yield frame(
        new Map<number, EntityState>(heap.map((index): [number, EntityState] => [index, "sorted"])),
        `Done: at most ${heap.length} course(s) can be taken.`,
        5,
        { result: heap.length },
    );
}

const module: AlgorithmModule = {
    id: "course-schedule-iii",
    name: "Course Schedule III",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the course list",
        "sort courses by their last day",
        "push each course duration onto a max-heap and add it to the load",
        "if the load exceeds the current last day",
        "drop the longest course from the heap and subtract it from the load",
        "done: the heap size is the maximum number of courses",
    ],
    education: {
        intuition:
            "Greedily take every course, then repair the schedule whenever it overflows. Because the courses are sorted by deadline, a single overload means some course must go, and dropping the longest one frees the most room. The heap makes that longest course available in logarithmic time.",
        invariants: [
            "The heap holds a feasible set of courses whose total duration fits before every deadline seen so far.",
            "The heap size is the maximum number of courses that can be scheduled from the prefix.",
            "The load equals the sum of the durations in the heap.",
        ],
        correctness:
            "After processing a prefix, the heap is feasible by construction: the only violation possible is the newest deadline, and it is repaired by evicting the maximum duration. Exchange argument: any optimal solution for the prefix that keeps fewer or equal courses can swap its longest course for the evicted one without increasing total time, so the heap size is optimal. Induction over the sorted courses proves the final count is the maximum.",
        complexityRationale:
            "Sorting is O(n log n). Each course is pushed once and popped at most once, and each heap operation costs O(log n), for O(n log n) total time. The heap stores at most n indices, so the space is O(n).",
        uses: [
            "Deadline-constrained scheduling of jobs",
            "Admission control with capacity budgets",
            "Teaching greedy repair with a priority queue",
        ],
        references: [
            "LeetCode 630, Course Schedule III",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            "For [[100,200],[200,1300],[1000,1250],[2000,3200]] the load reaches 100, then 300, then 1300, which exceeds 1250, so the 1000-duration course is dropped and the load returns to 300. The last course brings the load to 2300, within 3200, and 3 courses are kept.",
    },
};

export default module;
