/**
 * sort-characters-by-frequency.ts - Sort Characters by Frequency
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts how often each character occurs, groups the distinct characters into
 * buckets indexed by that count, then emits the buckets from the highest
 * frequency down. Each character is repeated as many times as it occurs, so
 * equal characters end up adjacent. Inside one bucket the characters keep
 * their first-seen order, which makes the output deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + k) - count in one pass, then bucket and emit; k is the largest count
 *   Space: O(n) - counts, buckets, and the emitted result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Characters are drawn as character boxes.
 *   - The character currently being counted is YELLOW (comparing).
 *   - Characters sharing the active bucket are PINK (highlight).
 *   - Characters already emitted are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output is a permutation of the input: no character is created or lost.
 *   - Characters with equal counts are ordered by first appearance.
 *   - An empty string produces an empty result.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = "tree";

function makeChars(
    text: string,
    counts: Map<string, number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return [...text].map((character, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: character,
        value: character,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, count: counts.get(character) ?? 0 },
    }));
}

function statesFor(chars: string[], target: string, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    chars.forEach((character, index) => {
        if (character === target) states.set(index, state);
    });
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const text = typeof input === "string" ? input : DEFAULT_INPUT;
    const chars = [...text];
    const counts = new Map<string, number>();
    const order: string[] = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeChars(text, counts, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            distinct: order.length,
            maxFrequency: counts.size === 0 ? 0 : Math.max(...counts.values()),
            ...extra,
        },
    });

    yield frame("Start with the input text and no counts yet.", 0);
    step += 1;

    for (let index = 0; index < chars.length; index += 1) {
        const character = chars[index];
        if (character === undefined) continue;
        const firstSighting = !counts.has(character);
        if (firstSighting) order.push(character);
        counts.set(character, (counts.get(character) ?? 0) + 1);
        yield frame(
            firstSighting
                ? `First sighting of "${character}": its count starts at 1.`
                : `"${character}" appears again: its count is now ${counts.get(character)}.`,
            firstSighting ? 1 : 0,
            new Map<number, EntityState>([[index, "comparing"]]),
            { character, count: counts.get(character) ?? 0 },
        );
        step += 1;
    }

    const maxFrequency = counts.size === 0 ? 0 : Math.max(...counts.values());
    const buckets: string[][] = Array.from({ length: maxFrequency + 1 }, () => []);
    yield frame(
        `The largest count is ${maxFrequency}, so create ${maxFrequency} frequency buckets.`,
        2,
    );
    step += 1;

    for (const character of order) {
        const frequency = counts.get(character) ?? 0;
        buckets[frequency]?.push(character);
        yield frame(
            `Place "${character}" in bucket ${frequency}.`,
            3,
            statesFor(chars, character, "highlight"),
            { bucket: frequency },
        );
        step += 1;
    }

    yield frame("Walk the buckets from the highest frequency down to 1.", 4);
    step += 1;

    const result: string[] = [];
    for (let frequency = maxFrequency; frequency >= 1; frequency -= 1) {
        for (const character of buckets[frequency] ?? []) {
            for (let repeat = 0; repeat < frequency; repeat += 1) result.push(character);
            yield frame(
                `Append "${character}" ${frequency} time(s); ${result.length} characters emitted.`,
                5,
                statesFor(chars, character, "sorted"),
                { emitted: result.length },
            );
            step += 1;
        }
    }

    const done = new Map<number, EntityState>(chars.map((_, index) => [index, "sorted"]));
    yield frame(
        `Done: "${result.join("")}" orders characters from most to least frequent.`,
        6,
        done,
        { result: result.join("") },
    );
}

const module: AlgorithmModule = {
    id: "sort-characters-by-frequency",
    name: "Sort Characters by Frequency",
    category: "sorting",
    complexity: { time: "O(n + k)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "text",
    run,
    pseudocode: [
        "count how often each character occurs",
        "record a new character the first time it is seen",
        "maxFrequency ← largest count; create that many buckets",
        "place each distinct character into the bucket for its count",
        "walk the buckets from maxFrequency down to 1",
        "for each character in a bucket: append it count times",
        "done: characters are grouped from most to least frequent",
    ],
    education: {
        intuition:
            "Counting how often each character appears turns the problem into a bucket sort: characters with the same count belong together, and walking buckets from the largest count down puts the most frequent characters first. Repeating a character as many times as it occurs keeps every copy adjacent.",
        invariants: [
            "counts holds the exact number of occurrences of every character seen so far.",
            "order lists each distinct character exactly once, in first-seen order.",
            "After bucket f is emitted, every character with a count greater than f has already been written.",
        ],
        correctness:
            "Bucket f contains exactly the characters that occur f times, so emitting bucket f before bucket f-1 puts a character with a larger count earlier. Each character is written exactly count times, so the output is a permutation of the input. Ties keep first-seen order, which is valid because any order among equal counts is accepted.",
        complexityRationale:
            "Counting is one pass over n characters. Creating and filling the buckets costs O(n + k) where k is the maximum count, and emitting is O(n). The maps and buckets hold at most n entries, so space is O(n).",
        uses: [
            "Grouping symbols in compression and run-length encoders",
            "Building frequency-ordered displays for text analysis",
            "A first example of bucket sort with a non-numeric key",
        ],
        references: [
            "LeetCode 451, Sort Characters By Frequency",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (sorting in linear time)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting)",
        ],
        workedExample:
            'For "tree": t and r each occur once, while e occurs twice. The buckets are 2: [e] and 1: [t, r], so the output is "eetr".',
    },
};

export default module;
