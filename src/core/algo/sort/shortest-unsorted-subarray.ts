/**
 * shortest-unsorted-subarray.ts – Shortest Unsorted Subarray
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Find the shortest contiguous window that, once sorted, leaves the whole
 * array sorted. A first pass tracks the largest value seen so far; any value
 * below it is out of place and pulls the right end of the window forward. A
 * second pass tracks the smallest value seen from the right; any value above
 * it pulls the left end backward. The final window is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – two linear passes
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element under inspection is YELLOW (comparing).
 *   - An element that extends the window is RED (swapped).
 *   - The final window boundaries are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An already sorted array reports a window length of zero.
 *   - Duplicates are allowed and never open the window on their own.
 *   - Non-numeric entries are ignored.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [2, 6, 4, 8, 10, 9, 15];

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
    let left = -1;
    let right = -1;

    const answer = (): number => (left < 0 || right < 0 ? 0 : right - left + 1);

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { left, right, answer: answer() },
    });

    yield frame("Start with the array.", 0);
    step += 1;

    let maxSoFar = -Infinity;
    for (let i = 0; i < values.length; i += 1) {
        const value = values[i] as number;
        yield frame(
            `Compare ${value} with the largest value to its left (${Number.isFinite(maxSoFar) ? maxSoFar : "none"}).`,
            1,
            new Map<number, EntityState>([[i, "comparing"]]),
        );
        step += 1;
        if (value < maxSoFar) {
            right = i;
            yield frame(
                `${value} is smaller than ${maxSoFar}, so the window must reach index ${right}.`,
                2,
                new Map<number, EntityState>([[i, "swapped"]]),
            );
            step += 1;
        } else {
            maxSoFar = value;
        }
    }
    yield frame(
        `Forward pass done: the right end is ${right}.`,
        2,
        right >= 0 ? new Map<number, EntityState>([[right, "highlight"]]) : new Map(),
    );
    step += 1;

    let minSoFar = Infinity;
    for (let i = values.length - 1; i >= 0; i -= 1) {
        const value = values[i] as number;
        yield frame(
            `Compare ${value} with the smallest value to its right (${Number.isFinite(minSoFar) ? minSoFar : "none"}).`,
            3,
            new Map<number, EntityState>([[i, "comparing"]]),
        );
        step += 1;
        if (value > minSoFar) {
            left = i;
            yield frame(
                `${value} is larger than ${minSoFar}, so the window must start at index ${left}.`,
                4,
                new Map<number, EntityState>([[i, "swapped"]]),
            );
            step += 1;
        } else {
            minSoFar = value;
        }
    }
    yield frame(
        `Backward pass done: the left end is ${left}.`,
        4,
        left >= 0 ? new Map<number, EntityState>([[left, "highlight"]]) : new Map(),
    );
    step += 1;

    const windowStates = new Map<number, EntityState>();
    for (let i = left; i >= 0 && i <= right; i += 1) windowStates.set(i, "highlight");
    yield frame(
        answer() === 0
            ? "Done: the array is already sorted."
            : `Done: sorting the window [${left}, ${right}] fixes the array (${answer()} element(s)).`,
        5,
        windowStates,
    );
}

const module: AlgorithmModule = {
    id: "shortest-unsorted-subarray",
    name: "Shortest Unsorted Subarray",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array",
        "scan left to right, tracking the largest value seen so far",
        "a value below that maximum marks the right end of the window",
        "scan right to left, tracking the smallest value seen so far",
        "a value above that minimum marks the left end of the window",
        "done: the window between the two marks must be sorted",
    ],
    education: {
        intuition:
            "An element only needs to move if something larger sits to its left or something smaller sits to its right. The rightmost such element and the leftmost such element bracket exactly the region that has to be reordered.",
        invariants: [
            "After the forward pass, right is the last index holding a value smaller than some earlier value.",
            "After the backward pass, left is the first index holding a value larger than some later value.",
            "Every index outside [left, right] is already in its final sorted position.",
        ],
        correctness:
            "If values[i] < max(values[0..i-1]) then values[i] cannot stay where it is, so the window must include i; taking the last such i gives the smallest possible right end. Symmetrically the first i with values[i] > min(values[i+1..]) gives the smallest possible left end. Sorting the window places each out-of-order value between all smaller and all larger values, and the outside elements already satisfy the global order, so the array becomes sorted and no shorter window can.",
        complexityRationale:
            "Each pass visits every element once and keeps only a running extreme, so time is O(n) and auxiliary space is O(1).",
        uses: [
            "Measuring how far a stream is from sorted order",
            "Deciding where to apply a local repair in incremental pipelines",
            "Merging two nearly sorted runs",
        ],
        references: [
            "LeetCode 581, Shortest Unsorted Continuous Subarray",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (loop invariants)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 (sorting properties)",
        ],
        workedExample:
            "For [2, 6, 4, 8, 10, 9, 15] the forward pass sets right = 2 (4 < 6) and right = 5 (9 < 10). The backward pass sets left = 4 (10 > 9) and left = 1 (6 > 4). Sorting [1, 5] = [6, 4, 8, 10, 9] gives [4, 6, 8, 9, 10], so the whole array becomes sorted and the window length is 5.",
    },
};

export default module;
