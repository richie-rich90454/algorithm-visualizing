/**
 * merge-intervals.ts - Merge Intervals
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a list of closed intervals, merge every pair that overlaps or touches
 * and return the disjoint intervals that cover exactly the same points. The
 * standard solution sorts the intervals by starting point, then sweeps once:
 * extend the current interval while the next one starts at or before its end,
 * otherwise emit the current one and start a new one.
 *
 * Sorting first is what makes the sweep correct: after the sort, any interval
 * that overlaps the current one must appear before any interval that starts
 * after the current end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) with a comparison sort; O(n^2) for the insertion sort
 *          shown here, which keeps the animation small and readable
 *   Space: O(n) for the sorted copy and the merged output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The interval being compared is YELLOW (comparing).
 *   - The current merged interval is PURPLE (pivot).
 *   - An interval absorbed into the current one flashes RED (swapped).
 *   - Emitted intervals are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Intervals are inclusive: [1, 3] and [3, 6] merge into [1, 6].
 *   - The output is sorted by start and pairwise disjoint.
 *   - Degenerate intervals such as [4, 4] are valid and merge normally.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Interval {
    start: number;
    end: number;
}

const DEFAULT_INPUT: number[][] = [
    [1, 3],
    [2, 6],
    [8, 10],
    [15, 18],
];

/** Coerce one entry into an interval, or null when it carries no usable pair. */
function toInterval(entry: unknown): Interval | null {
    if (Array.isArray(entry) && entry.length >= 2) {
        const a = entry[0];
        const b = entry[1];
        if (
            typeof a === "number" &&
            typeof b === "number" &&
            Number.isFinite(a) &&
            Number.isFinite(b)
        ) {
            return { start: Math.min(a, b), end: Math.max(a, b) };
        }
        return null;
    }
    if (entry && typeof entry === "object") {
        const record = entry as { start?: unknown; end?: unknown };
        if (
            typeof record.start === "number" &&
            typeof record.end === "number" &&
            Number.isFinite(record.start) &&
            Number.isFinite(record.end)
        ) {
            return {
                start: Math.min(record.start, record.end),
                end: Math.max(record.start, record.end),
            };
        }
    }
    return null;
}

function makeBars(
    intervals: Interval[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return intervals.map((interval, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `[${interval.start}, ${interval.end}]`,
        value: { start: interval.start, end: interval.end },
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, start: interval.start, end: interval.end },
    }));
}

/**
 * The Merge Intervals generator.
 *
 * @param input An array of [start, end] pairs or { start, end } objects.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const items: Interval[] = source
        .map((entry) => toInterval(entry))
        .filter((entry): entry is Interval => entry !== null);

    let step = 0;
    let comparisons = 0;
    let merges = 0;

    const frame = (
        intervals: Interval[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(intervals, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, merges, ...extra },
    });

    yield frame(items, new Map(), "Merge intervals starts with the raw interval list.", 0);
    step += 1;

    // ------------------------------------------------------------------
    // Phase 1: insertion sort by starting point.
    // ------------------------------------------------------------------
    for (let i = 1; i < items.length; i += 1) {
        const key = items[i] as Interval;
        let j = i - 1;
        while (j >= 0) {
            const left = items[j] as Interval;
            comparisons += 1;
            yield frame(
                items,
                new Map<number, EntityState>([
                    [j, "comparing"],
                    [i, "pivot"],
                ]),
                `Comparing start ${left.start} with the key start ${key.start}.`,
                1,
            );
            step += 1;
            if (left.start <= key.start) {
                break;
            }
            items[j + 1] = left;
            yield frame(
                items,
                new Map<number, EntityState>([
                    [j, "swapped"],
                    [j + 1, "highlight"],
                ]),
                `Shifting [${left.start}, ${left.end}] right to open a slot.`,
                1,
            );
            step += 1;
            j -= 1;
        }
        items[j + 1] = key;
    }

    // ------------------------------------------------------------------
    // Phase 2: sweep and merge.
    // ------------------------------------------------------------------
    const merged: Interval[] = [];
    if (items.length === 0) {
        yield frame([], new Map(), "No intervals to merge.", 6);
        step += 1;
        return;
    }

    let current = items[0] as Interval;
    yield frame(
        items,
        new Map<number, EntityState>([[0, "pivot"]]),
        `Sweeping with the first interval [${current.start}, ${current.end}].`,
        2,
    );
    step += 1;

    for (let i = 1; i < items.length; i += 1) {
        const next = items[i] as Interval;
        yield frame(
            items,
            new Map<number, EntityState>([
                [i, "comparing"],
                [i - 1, "pivot"],
            ]),
            `Comparing [${next.start}, ${next.end}] with the current end ${current.end}.`,
            2,
        );
        step += 1;
        if (next.start <= current.end) {
            current = { start: current.start, end: Math.max(current.end, next.end) };
            merges += 1;
            yield frame(
                items,
                new Map<number, EntityState>([
                    [i, "swapped"],
                    [i - 1, "pivot"],
                ]),
                `Overlap found - current interval grows to [${current.start}, ${current.end}].`,
                3,
            );
            step += 1;
        } else {
            merged.push(current);
            yield frame(
                items,
                new Map<number, EntityState>([
                    [i, "highlight"],
                    [i - 1, "sorted"],
                ]),
                `No overlap - emitting [${current.start}, ${current.end}] and starting [${next.start}, ${next.end}].`,
                4,
                { emitted: merged.length },
            );
            step += 1;
            current = next;
        }
    }

    merged.push(current);
    yield frame(
        items,
        new Map<number, EntityState>([[items.length - 1, "sorted"]]),
        `Emitting the final interval [${current.start}, ${current.end}].`,
        5,
        { emitted: merged.length },
    );
    step += 1;

    yield frame(
        merged,
        new Map<number, EntityState>(
            merged.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Merged into ${merged.length} disjoint interval(s).`,
        6,
        { emitted: merged.length },
    );
}

const module: AlgorithmModule = {
    id: "merge-intervals",
    name: "Merge Intervals",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the interval list",
        "sort the intervals by starting point",
        "scan with the current interval from the first one",
        "if the next interval starts before the current ends, extend the current end",
        "otherwise emit the current interval and make the next one current",
        "emit the final current interval",
        "done: the emitted intervals are disjoint and cover the input",
    ],
    education: {
        intuition:
            "Overlapping intervals form clusters. If the list is ordered by starting point, every interval that overlaps the one being swept must be the very next ones, so a single left-to-right pass can absorb them. The pass only needs to remember the farthest end seen so far in the current cluster.",
        invariants: [
            "Everything before the sweep pointer is emitted or absorbed into the current interval.",
            "The current interval covers every input interval already visited.",
            "Emitted intervals end before the current interval starts.",
        ],
        correctness:
            "After sorting, if an interval starts at or before the current end it shares at least one point with the current interval, so replacing the end by the larger of the two ends preserves coverage. If it starts after the current end, no later interval can overlap the current one either, because later starts are at least as large. Emitting is therefore safe, and the final emitted interval closes the last cluster.",
        complexityRationale:
            "A comparison sort costs O(n log n); the insertion sort in this animation costs O(n^2) in the worst case but keeps the frame count small. The sweep is O(n). The sorted copy and the merged output each hold O(n) intervals.",
        uses: [
            "Calendar and meeting-room availability",
            "Coalescing memory or file extents",
            "Genomic interval annotation",
            "Network address range aggregation",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Section 16.1 (interval scheduling)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy interval problems)",
        ],
        workedExample:
            "Sorting [[1, 3], [2, 6], [8, 10], [15, 18]] keeps the order. The sweep starts with [1, 3], sees [2, 6] (2 <= 3) and extends to [1, 6], emits it when [8, 10] starts after 6, then emits [8, 10] and [15, 18] separately.",
    },
};

export default module;
