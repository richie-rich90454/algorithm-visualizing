/**
 * minimum-absolute-difference.ts - Minimum Absolute Difference
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an array of numbers, find every pair of elements whose absolute
 * difference is as small as possible. Sorting the array first is the key
 * insight: the closest pair in value must be neighbors in sorted order,
 * because any value between two elements would sit between them and be at
 * least as close to one of them. After sorting, one linear scan over adjacent
 * pairs finds the minimum difference and collects every pair that attains it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) with a good sort; O(n²) here because the teaching
 *          implementation uses insertion sort to expose every shift
 *   Space: O(1) auxiliary for the sort, O(n) for the recorded pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the values in their current order.
 *   - The two elements being compared or inserted are YELLOW (comparing).
 *   - The sorted prefix during insertion sort is GREEN (sorted).
 *   - At the end, every element belonging to a minimum-difference pair is
 *     PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Duplicates are allowed: a repeated value gives a difference of zero.
 *   - Fewer than two values produce an empty pair list.
 *   - The pair list is order-independent; each pair is stored ascending.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [4, 2, 1, 3, 6];

/** Snapshot the current values as one bar per element. */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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

/** Build an index -> state map from a list of indices and one state. */
function mark(indices: number[], state: EntityState): Map<number, EntityState> {
    return new Map(indices.map((index) => [index, state]));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const values: number[] = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));

    let step = 0;
    let minDiff = Number.POSITIVE_INFINITY;
    let pairs: number[][] = [];

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            minDiff: Number.isFinite(minDiff) ? minDiff : 0,
            pairCount: pairs.length,
            ...extra,
        },
    });

    yield frame("Initial array - pairs are compared in sorted order.", 0, new Map());
    step += 1;

    // Insertion sort: every shift and placement is one frame.
    for (let i = 1; i < values.length; i += 1) {
        const key = values[i] as number;
        let j = i - 1;
        const sortedPrefix = new Map<number, EntityState>(
            Array.from({ length: i }, (_, index) => [index, "sorted" as EntityState]),
        );
        sortedPrefix.set(i, "comparing");
        yield {
            stepNumber: step,
            entities: makeBars(values, sortedPrefix),
            edges: [],
            description: `Insert ${key} into the sorted prefix of length ${i}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { minDiff: 0, pairCount: 0 },
        };
        step += 1;

        while (j >= 0 && (values[j] as number) > key) {
            values[j + 1] = values[j] as number;
            const states = new Map<number, EntityState>([
                [j, "comparing"],
                [j + 1, "swapped"],
            ]);
            yield {
                stepNumber: step,
                entities: makeBars(values, states),
                edges: [],
                description: `Shift ${values[j]} right to open a slot for ${key}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { minDiff: 0, pairCount: 0 },
            };
            step += 1;
            j -= 1;
        }
        values[j + 1] = key;
        yield {
            stepNumber: step,
            entities: makeBars(values, mark([j + 1], "sorted")),
            edges: [],
            description: `Place ${key} at position ${j + 1}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { minDiff: 0, pairCount: 0 },
        };
        step += 1;
    }

    if (values.length < 2) {
        yield frame("Done: fewer than two values, so there are no pairs.", 6, new Map());
        return;
    }

    // Linear scan over adjacent sorted pairs.
    for (let i = 0; i + 1 < values.length; i += 1) {
        const left = values[i] as number;
        const right = values[i + 1] as number;
        const diff = right - left;

        yield frame(
            `Adjacent pair (${left}, ${right}) has difference ${diff}.`,
            2,
            mark([i, i + 1], "comparing"),
            { diff },
        );
        step += 1;

        if (diff < minDiff) {
            minDiff = diff;
            pairs = [];
            yield frame(
                `New smallest difference ${diff} - discard older pairs.`,
                3,
                mark([i, i + 1], "pivot"),
                { diff },
            );
            step += 1;
        }
        if (diff === minDiff) {
            pairs.push([left, right]);
            yield frame(
                `Record pair (${left}, ${right}) for difference ${diff}.`,
                4,
                mark([i, i + 1], "pivot"),
                { diff },
            );
            step += 1;
        }
    }

    yield frame(
        `Scan complete: ${pairs.length} pair(s) tie for the minimum difference ${minDiff}.`,
        5,
        new Map(values.map((_, index) => [index, "sorted" as EntityState])),
    );
    step += 1;

    const pairIndices = new Set<number>();
    pairs.forEach((pair) => {
        pair.forEach((value) => {
            const index = values.indexOf(value);
            if (index >= 0) pairIndices.add(index);
        });
    });
    yield frame(
        `Done: minimum difference is ${minDiff} across ${pairs.length} pair(s).`,
        6,
        new Map(Array.from(pairIndices, (index) => [index, "pivot" as EntityState])),
        { pairs: pairs.flat() },
    );
}

/** The Minimum Absolute Difference module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort the values first. Once the array is ordered, any closest pair must be neighbors: if x and z are the closest pair and y sits between them, then y is at least as close to x or z, so a neighboring pair would be at least as good. One adjacent scan then finds the smallest gap and gathers every pair that achieves it.",
        invariants: [
            "After insertion sort, A[0..i] is nondecreasing.",
            "During the scan, minDiff is the smallest adjacent difference seen so far.",
            "Every recorded pair has difference exactly minDiff.",
        ],
        correctness:
            "The sort produces a nondecreasing array. For any two values a <= b, every value between them lies in the sorted range [a, b], so the gap b - a is at least the largest adjacent gap inside that range, hence at least the minimum adjacent gap. Therefore the overall minimum absolute difference occurs between neighbors, and scanning every neighbor cannot miss a pair that attains it.",
        complexityRationale:
            "Insertion sort performs O(n²) comparisons and shifts in the worst case, and the adjacent scan is O(n), so time is O(n²) in this teaching version; a comparison sort lowers it to O(n log n). The sort is in place, and the pair list holds at most n - 1 pairs, so space is O(n) for output and O(1) auxiliary.",
        uses: [
            "Clustering values that are nearly equal",
            "Detecting near-duplicate measurements",
            "Choosing the closest pair before a more expensive comparison",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th ed., Chapter 2",
            "Sedgewick and Wayne, Algorithms, 4th ed., Section 2.1",
        ],
        workedExample:
            "Sort [4, 2, 1, 3, 6] to [1, 2, 3, 4, 6]. Adjacent differences are 1, 1, 1, 2. The minimum is 1, attained by (1, 2), (2, 3), and (3, 4).",
    },
    id: "minimum-absolute-difference",
    name: "Minimum Absolute Difference",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: read the array and set minDiff ← infinity",
        "sort the array ascending with insertion sort",
        "for each adjacent pair i, i+1: d ← A[i+1] - A[i]",
        "if d < minDiff: minDiff ← d and clear the pairs",
        "if d = minDiff: record the pair (A[i], A[i+1])",
        "after the scan: every adjacent pair has been checked",
        "done: return all pairs whose difference equals minDiff",
    ],
};

export default module;
