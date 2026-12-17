/**
 * largest-number.ts - Largest Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Arrange a list of nonnegative integers so that their concatenation is the
 * largest possible number. The trick is a custom comparison: x should come
 * before y exactly when the string xy is larger than yx. That comparator is
 * transitive for this problem, so any comparison sort that honors it produces
 * the optimal arrangement.
 *
 * The animation uses bubble sort so every comparison and swap is visible, then
 * concatenates the settled order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) for this bubble-sort animation; O(n log n) with a
 *          comparison sort, where each comparison costs O(log n) digit work
 *   Space: O(n) for the string copies and the working array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two numbers being compared are YELLOW (comparing).
 *   - A pair that changes places flashes RED (swapped).
 *   - The settled order is PINK (highlight) before the final concatenation.
 *   - The finished arrangement is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result is a rearrangement of the input, never a subset.
 *   - Leading zeros are collapsed: an all-zero input reports "0".
 *   - Stable when two numbers tie under the comparator.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [3, 30, 34, 5, 9];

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

/** True when appending y after x is at least as large as appending x after y. */
function xBeforeY(x: number, y: number): boolean {
    return `${x}${y}` >= `${y}${x}`;
}

/**
 * The Largest Number generator.
 *
 * @param input The array of integers to arrange.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const arr: number[] = source
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));

    let step = 0;
    let comparisons = 0;
    let swaps = 0;

    const frame = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, swaps, ...extra },
    });

    yield frame(arr, new Map(), "Largest number starts with the raw list.", 0);
    step += 1;

    const n = arr.length;
    for (let pass = 0; pass < n; pass += 1) {
        let swapped = false;
        for (let i = 0; i + 1 < n - pass; i += 1) {
            const left = arr[i] as number;
            const right = arr[i + 1] as number;
            comparisons += 1;
            yield frame(
                arr,
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [i + 1, "comparing"],
                ]),
                `Comparing ${left}${right} with ${right}${left}.`,
                1,
            );
            step += 1;
            if (!xBeforeY(left, right)) {
                arr[i] = right;
                arr[i + 1] = left;
                swaps += 1;
                swapped = true;
                yield frame(
                    arr,
                    new Map<number, EntityState>([
                        [i, "swapped"],
                        [i + 1, "swapped"],
                    ]),
                    `Swapped: ${right} now precedes ${left}.`,
                    2,
                );
                step += 1;
            }
        }
        if (!swapped) {
            break;
        }
    }

    yield frame(
        arr,
        new Map<number, EntityState>(
            arr.map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
        "No adjacent pair can improve the concatenation; the order is settled.",
        3,
    );
    step += 1;

    const joined = arr.map((value) => String(value)).join("");
    const result = joined.length > 0 && /^0+$/.test(joined) ? "0" : joined;

    yield frame(
        arr,
        new Map<number, EntityState>(
            arr.map((_, index) => [index, "highlight"] as [number, EntityState]),
        ),
        `Concatenating the settled order gives ${result}.`,
        4,
        { result },
    );
    step += 1;

    yield frame(
        arr,
        new Map<number, EntityState>(
            arr.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: ${result} is the largest concatenation.`,
        5,
        { result },
    );
}

const module: AlgorithmModule = {
    id: "largest-number",
    name: "Largest Number",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the numbers as strings",
        "compare x followed by y against y followed by x",
        "if x·y is smaller, swap x and y",
        "when a pass makes no swaps, the order is settled",
        "concatenate the settled order",
        "done: the concatenation is the largest possible number",
    ],
    education: {
        intuition:
            "The best local decision is to put whichever number first makes the concatenation bigger. Comparing xy with yx captures exactly that choice, and the resulting comparator is transitive for this problem, so sorting by it is globally optimal.",
        invariants: [
            "Every pass leaves the array a permutation of the input.",
            "After pass p, the last p positions hold the p largest blocks under the comparator.",
            "No adjacent pair is out of order once the final pass completes.",
        ],
        correctness:
            "If xy >= yx for every adjacent pair, the concatenation cannot be improved by swapping neighbors. Because the comparator is transitive, a local optimum is a global optimum: any other permutation differs by a sequence of adjacent swaps, and each swap that creates a better order would violate the local condition. The settled order therefore yields the maximum concatenation.",
        complexityRationale:
            "Bubble sort performs O(n^2) comparator calls and each call builds two short strings of O(log n) digits, so the animation is O(n^2 log n). A library comparison sort reduces the number of calls to O(n log n) comparisons. The working array and string copies use O(n) space.",
        uses: [
            "Forming the largest identifier from numeric fields",
            "Teaching custom comparators and transitivity",
            "Ordering version-like components in display strings",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 8 (sorting lower bounds)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.3 (comparison sorting)",
        ],
        workedExample:
            "For [3, 30, 34, 5, 9] the comparator prefers 9 before 5, 5 before 34, 34 before 3, and 3 before 30. The settled order is [9, 5, 34, 3, 30], whose concatenation is 9534330.",
    },
};

export default module;
