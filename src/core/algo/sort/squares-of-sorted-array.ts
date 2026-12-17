/**
 * squares-of-sorted-array.ts – Squares of a Sorted Array
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given values in nondecreasing order, return their squares in nondecreasing
 * order without re-sorting. Squaring folds the line at zero, so the largest
 * square always comes from one of the two ends. Two pointers walk inward from
 * the ends and fill the result from the back, each step consuming the larger
 * magnitude.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) after the initial sort – each pointer moves at most n times
 *   Space: O(n) for the result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two pointers are YELLOW (comparing).
 *   - The position just written in the result is RED (swapped).
 *   - Filled result cells turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The input is defensively sorted, so unsorted arrays still work.
 *   - Empty input produces an empty result.
 *   - Duplicates and zero are handled by the magnitude comparison.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [-4, -1, 0, 3, 10];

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
    const sorted = [...values].sort((a, b) => a - b);
    const result: number[] = new Array<number>(sorted.length).fill(0);

    let step = 0;
    let left = 0;
    let right = sorted.length - 1;
    let write = sorted.length - 1;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(sorted, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { left, right, write, result: result.slice() },
    });

    yield frame(
        "Start with the sorted values.",
        0,
        new Map(sorted.map((_, index) => [index, "idle"] as [number, EntityState])),
    );
    step += 1;

    yield frame("One pointer at each end, writing the result from the back.", 1);
    step += 1;

    while (left <= right) {
        const leftSquare = (sorted[left] as number) * (sorted[left] as number);
        const rightSquare = (sorted[right] as number) * (sorted[right] as number);
        yield frame(
            `Compare |${sorted[left]}| and |${sorted[right]}|.`,
            2,
            new Map<number, EntityState>([
                [left, "comparing"],
                [right, left === right ? "comparing" : "highlight"],
            ]),
        );
        step += 1;

        if (leftSquare >= rightSquare) {
            result[write] = leftSquare;
            const states = new Map<number, EntityState>([[left, "swapped"]]);
            for (let i = write + 1; i < result.length; i += 1)
                states.set(Math.min(i, sorted.length - 1), "sorted");
            yield frame(
                `Write ${leftSquare} at position ${write} and move the left pointer.`,
                3,
                states,
            );
            left += 1;
        } else {
            result[write] = rightSquare;
            const states = new Map<number, EntityState>([[right, "swapped"]]);
            for (let i = write + 1; i < result.length; i += 1)
                states.set(Math.min(i, sorted.length - 1), "sorted");
            yield frame(
                `Write ${rightSquare} at position ${write} and move the right pointer.`,
                3,
                states,
            );
            right -= 1;
        }
        write -= 1;
        step += 1;

        yield frame(
            "Result slot filled; continue while the pointers have not crossed.",
            4,
            new Map<number, EntityState>([[Math.max(write + 1, 0), "sorted"]]),
        );
        step += 1;
    }

    yield frame(
        `Done: squares in order are [${result.join(", ")}].`,
        5,
        new Map<number, EntityState>(
            sorted.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
    );
}

const module: AlgorithmModule = {
    id: "squares-of-sorted-array",
    name: "Squares of a Sorted Array",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the sorted values",
        "place one pointer at the smallest value and one at the largest",
        "compare the squared magnitudes at the two pointers",
        "write the larger square at the end of the result and move that pointer",
        "keep filling the result from the back until the pointers meet",
        "done: the result holds every square in sorted order",
    ],
    education: {
        intuition:
            "Squaring makes big negatives positive, so the sorted order of the squares interleaves the two ends of the original array. The largest remaining square is always at one of the ends, which is exactly what two pointers can decide locally.",
        invariants: [
            "All squares to the right of write are already placed in nondecreasing order.",
            "The unplaced squares are exactly those of sorted[left..right].",
            "Every placed square is at least as large as any unplaced square.",
        ],
        correctness:
            "At each step the largest unplaced square is the larger of the two end magnitudes, because the array is sorted and |x| is V-shaped with its minimum near zero. Writing that value at write and shrinking the corresponding side preserves the invariant. When the pointers cross, every square has been written in nondecreasing order.",
        complexityRationale:
            "The initial sort is O(n log n) only for defensive normalization; the two-pointer merge moves one pointer per iteration, so it is O(n). The result array holds n values, giving O(n) space.",
        uses: [
            "Ordering magnitudes of signed measurements",
            "Preparing squared distances for range queries",
            "Teaching merge-like two-pointer scans",
        ],
        references: [
            "LeetCode 977, Squares of a Sorted Array",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (merging)",
            "Sedgewick and Wayne, Algorithms, Section 2.2 (mergesort)",
        ],
        workedExample:
            "For [-4, -1, 0, 3, 10] the pointers compare 16 with 100, write 100, then 16 with 9, write 16, then 1 with 9, write 9, then 1 with 0, write 1, then 0. The result is [0, 1, 9, 16, 100].",
    },
};

export default module;
