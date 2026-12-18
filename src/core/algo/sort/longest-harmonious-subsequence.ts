/**
 * longest-harmonious-subsequence.ts – Longest Harmonious Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A harmonious subsequence has a maximum minus minimum of exactly one, so it
 * may only contain two adjacent values x and x + 1. After sorting, all copies
 * of x and x + 1 sit next to each other, and a sliding window that spans at
 * most one unit finds the longest such block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting dominates the linear window
 *   Space: O(n) for the sorted copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The window's right edge is YELLOW (comparing).
 *   - Elements leaving the window on the left are RED (swapped).
 *   - The longest harmonious window found so far is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An all-equal array reports 0: the spread is 0, not 1.
 *   - Duplicates are counted, since a subsequence may reuse equal values.
 *   - Non-numeric entries are ignored.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [1, 3, 2, 2, 5, 2, 3, 7];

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values: number[] = Array.isArray(input)
        ? (input as unknown[]).filter(
              (value): value is number => typeof value === "number" && Number.isFinite(value),
          )
        : [...DEFAULT_INPUT];

    let step = 0;
    let best = 0;
    let left = 0;
    let right = 0;

    const frame = (
        description: string,
        line: number,
        shown: number[],
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(shown, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { best, left, right },
    });

    yield frame("Start with the array.", 0, values);
    step += 1;

    const sorted = [...values].sort((a, b) => a - b);
    yield frame("Sorted copy: equal values are now adjacent.", 1, sorted);
    step += 1;

    for (right = 0; right < sorted.length; right += 1) {
        yield frame(
            `Window right edge at ${sorted[right]}.`,
            2,
            sorted,
            new Map<number, EntityState>([[right, "comparing"]]),
        );
        step += 1;

        while ((sorted[right] as number) - (sorted[left] as number) > 1) {
            yield frame(
                `Spread ${(sorted[right] as number) - (sorted[left] as number)} is too wide, dropping ${sorted[left]}.`,
                3,
                sorted,
                new Map<number, EntityState>([
                    [left, "swapped"],
                    [right, "comparing"],
                ]),
            );
            step += 1;
            left += 1;
        }

        const length = right - left + 1;
        if ((sorted[right] as number) - (sorted[left] as number) === 1 && length > best) {
            best = length;
            const states = new Map<number, EntityState>();
            for (let i = left; i <= right; i += 1) states.set(i, "highlight");
            yield frame(
                `Spread is exactly 1 over ${length} elements – new best.`,
                4,
                sorted,
                states,
            );
            step += 1;
        }

        yield frame(
            "Advance the right edge.",
            5,
            sorted,
            new Map<number, EntityState>([[right, "highlight"]]),
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < sorted.length; i += 1) finalStates.set(i, "sorted");
    yield frame(
        `Done: the longest harmonious subsequence has length ${best}.`,
        6,
        sorted,
        finalStates,
    );
}

const module: AlgorithmModule = {
    id: "longest-harmonious-subsequence",
    name: "Longest Harmonious Subsequence",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array",
        "sort a copy of the values",
        "slide a window [left, right] over the sorted values",
        "while the window maximum minus minimum exceeds 1, move left",
        "if the window spans exactly 1, record its length as the best",
        "advance right and repeat",
        "done: report the longest harmonious length",
    ],
    education: {
        intuition:
            "A harmonious subsequence can only mix two values that differ by one. Sorting groups equal values together, so the problem becomes finding the longest run of elements whose largest and smallest differ by exactly one.",
        invariants: [
            "The window [left, right] always has spread at most 1.",
            "best is the longest window with spread exactly 1 seen so far.",
            "Moving right can only increase the spread, which the inner loop repairs.",
        ],
        correctness:
            "Any harmonious subsequence uses values x and x + 1 for some x, and after sorting all such values form a contiguous block. The window scan visits every maximal block with spread at most 1 and records it when the spread is exactly 1, so it finds the longest possible one.",
        complexityRationale:
            "Sorting costs O(n log n). The window pointers each move forward at most n times, so the scan is O(n). The sorted copy uses O(n) space.",
        uses: [
            "Finding the strongest pair of adjacent categories in a histogram",
            "Detecting nearly constant runs in time series",
            "Teaching two-pointer windows over sorted data",
        ],
        references: [
            "LeetCode 594, Longest Harmonious Subsequence",
            "Sedgewick and Wayne, Algorithms, Section 2.5 (applications of sorting)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2",
        ],
        workedExample:
            "For [1, 3, 2, 2, 5, 2, 3, 7] the sorted copy is [1, 2, 2, 2, 3, 3, 5, 7]. The window over [2, 2, 2, 3, 3] has spread 1 and length 5, which no other window beats, so the answer is 5.",
    },
};

export default module;
