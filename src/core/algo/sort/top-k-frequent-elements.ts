/**
 * top-k-frequent-elements.ts - Top K Frequent Elements
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given numbers and a count k, return the k values that appear most often.
 * Instead of sorting all distinct values, the algorithm counts occurrences,
 * drops each value into a bucket indexed by its frequency, and then walks the
 * buckets from the highest frequency down, collecting values until k are
 * chosen. Bucket indexes are bounded by the array length, so the whole method
 * is linear after counting.
 *
 * Ties inside one bucket are resolved by ascending value, which makes the
 * output deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + d log d) - counting plus sorting each bucket (d distinct values)
 *   Space: O(n) for the buckets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are distinct values; their height is the current count.
 *   - The value being counted is YELLOW (comparing).
 *   - The bucket being scanned is PINK (highlight).
 *   - Collected values turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bucket f holds exactly the values that occur f times.
 *   - The scan visits frequencies in descending order, so the first k values
 *     collected have the k largest frequencies.
 *   - k larger than the number of distinct values returns them all.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { nums: [1, 1, 1, 2, 2, 3], k: 2 };

interface TopKInput {
    nums: number[];
    k: number;
}

function normalize(input: unknown): TopKInput {
    if (input && typeof input === "object" && !Array.isArray(input)) {
        const raw = input as Partial<TopKInput>;
        if (Array.isArray(raw.nums)) {
            const nums = raw.nums
                .map((value) => Number(value))
                .filter((value) => Number.isFinite(value))
                .map((value) => Math.trunc(value));
            return { nums, k: Math.max(0, Math.trunc(Number(raw.k ?? 0))) };
        }
    }
    return { nums: [...DEFAULT_INPUT.nums], k: DEFAULT_INPUT.k };
}

function makeBars(
    distinct: number[],
    counts: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return distinct.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${value}×${counts[index] ?? 0}`,
        value: counts[index] ?? 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, number: value, count: counts[index] ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const data = normalize(input);
    const distinct = [...new Set(data.nums)].sort((a, b) => a - b);
    const counts = new Array<number>(distinct.length).fill(0);
    const positionOf = new Map<number, number>();
    distinct.forEach((value, index) => positionOf.set(value, index));

    let step = 0;
    let bucket = -1;
    const chosen: number[] = [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(distinct, counts, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { k: data.k, collected: chosen.length, bucket, distinct: distinct.length, ...extra },
    });

    yield frame(
        new Map(),
        `Top ${data.k} frequent elements over ${data.nums.length} number(s).`,
        0,
    );
    step += 1;

    for (const number of data.nums) {
        const position = positionOf.get(number) ?? 0;
        counts[position] = (counts[position] ?? 0) + 1;
        yield frame(
            new Map([[position, "comparing"]]),
            `Saw ${number}; its count is now ${counts[position]}.`,
            1,
            {
                number,
            },
        );
        step += 1;
    }

    const maxFreq = counts.reduce((best, count) => Math.max(best, count), 0);
    const buckets: number[][] = Array.from({ length: maxFreq + 1 }, () => []);
    distinct.forEach((value, index) => {
        buckets[counts[index] as number]?.push(value);
    });
    for (const items of buckets) items.sort((a, b) => a - b);

    for (let index = 0; index < distinct.length; index += 1) {
        const value = distinct[index] as number;
        const count = counts[index] as number;
        yield frame(
            new Map([[index, "comparing"]]),
            `Value ${value} occurs ${count} time(s), so it joins bucket ${count}.`,
            2,
            {
                value,
                frequency: count,
            },
        );
        step += 1;
    }

    let done = data.k <= 0;
    for (let frequency = maxFreq; frequency >= 1 && !done; frequency -= 1) {
        const items = buckets[frequency] ?? [];
        if (items.length === 0) continue;
        bucket = frequency;
        const bucketStates = new Map<number, EntityState>();
        for (const value of items) {
            const position = positionOf.get(value);
            if (position !== undefined) bucketStates.set(position, "highlight");
        }
        yield frame(bucketStates, `Scanning bucket ${frequency}: ${items.join(", ")}.`, 3, {
            frequency,
        });
        step += 1;

        for (const value of items) {
            if (chosen.length >= data.k) {
                done = true;
                break;
            }
            chosen.push(value);
            const position = positionOf.get(value) as number;
            const states = new Map<number, EntityState>(bucketStates);
            states.set(position, "sorted");
            yield frame(states, `Collected ${value}; ${chosen.length} of ${data.k} chosen.`, 4, {
                value,
                frequency,
            });
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const value of chosen) {
        const position = positionOf.get(value);
        if (position !== undefined) finalStates.set(position, "sorted");
    }
    yield frame(
        finalStates,
        `Done: the top ${data.k} frequent values are ${chosen.join(", ") || "none"}.`,
        5,
        {
            resultCount: chosen.length,
            result: chosen.join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "top-k-frequent-elements",
    name: "Top K Frequent Elements",
    category: "sorting",
    complexity: { time: "O(n + d log d)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the numbers and k",
        "count how often each value appears",
        "bucket values by their frequency",
        "scan buckets from the highest frequency down",
        "collect values until k are chosen",
        "done: report the k most frequent values",
    ],
    education: {
        intuition:
            "A value's frequency is at most n, so an array indexed by frequency replaces a full sort. Counting fills the buckets, and walking them from high to low hands back the most frequent values first. This is counting sort applied to frequencies instead of values.",
        invariants: [
            "After counting, counts[v] equals the number of occurrences of v.",
            "Bucket f contains exactly the values with frequency f.",
            "Every collected value has a frequency at least as large as any uncollected one.",
        ],
        correctness:
            "The bucket index is the exact frequency, so scanning buckets from the maximum down enumerates values in nonincreasing frequency order. Taking the first k therefore yields the k largest frequencies, and the tie-break by ascending value is only a deterministic choice among equals. Counting is exact, so no value is misplaced.",
        complexityRationale:
            "Counting touches each of n numbers once. Building buckets touches d distinct values, and sorting inside buckets costs at most O(d log d) in total. The bucket array has at most n + 1 slots, so the space is O(n).",
        uses: [
            "Trending terms and heavy hitters",
            "Log analysis by event type",
            "Teaching counting sort on a derived key",
        ],
        references: [
            "LeetCode 347, Top K Frequent Elements",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (counting sort)",
        ],
        workedExample:
            "For [1,1,1,2,2,3] with k = 2 the counts are 1→3, 2→2, 3→1. Buckets are 3:[1], 2:[2], 1:[3]. Scanning from 3 collects 1, then from 2 collects 2, and k = 2 is reached; the answer is [1, 2].",
    },
};

export default module;
