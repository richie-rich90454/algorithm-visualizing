/**
 * simultaneous-min-max.ts – Simultaneous Minimum and Maximum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A naive scan compares every element against both a running minimum and a
 * running maximum, costing 2(n-1) comparisons. Processing the array in pairs is
 * cheaper: compare the two elements of a pair once, then spend one comparison
 * against the running minimum (for the smaller one) and one against the running
 * maximum (for the larger one). That is three comparisons per pair instead of
 * four, so at most 3⌊n/2⌋ + 2 comparisons are needed in total, and an odd
 * leftover element is compared against both extremes at the end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass over the array
 *   Space: O(1) auxiliary – four index/value variables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair under inspection is YELLOW (comparing).
 *   - The running minimum and maximum are PINK (highlight).
 *   - The final minimum and maximum turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal in comparisons: 3⌊n/2⌋ is a known lower bound for finding both.
 *   - Finds both extremes in one pass, unlike two separate scans.
 *   - Works on any totally ordered type; numbers are shown here.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with placeholder positions.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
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

/**
 * The Simultaneous Minimum and Maximum generator.
 *
 * @param input The array of numbers to scan.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [7, 2, 9, 4, 1, 8, 5];

    let step = 0;
    let comparisons = 0;
    let minValue = 0;
    let maxValue = 0;
    let minIndex = -1;
    let maxIndex = -1;

    const meta = (): Record<string, number> => ({ comparisons, min: minValue, max: maxValue });

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – no minimum or maximum has been chosen yet.",
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    if (arr.length === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: "Empty input has neither a minimum nor a maximum.",
            codeLineNumber: 5,
            layout: "array",
            meta: meta(),
        };
        return;
    }

    if (arr.length === 1) {
        minValue = arr[0] as number;
        maxValue = minValue;
        minIndex = 0;
        maxIndex = 0;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "sorted"]])),
            edges: [],
            description: `A single element ${minValue} is both the minimum and the maximum.`,
            codeLineNumber: 0,
            layout: "array",
            meta: meta(),
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "sorted"]])),
            edges: [],
            description: `Minimum ${minValue} and maximum ${maxValue} found with no comparisons.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(),
        };
        return;
    }

    // Seed the running extremes from the first pair, paying one comparison.
    const first = arr[0] as number;
    const second = arr[1] as number;
    comparisons += 1;
    if (first <= second) {
        minValue = first;
        minIndex = 0;
        maxValue = second;
        maxIndex = 1;
    } else {
        minValue = second;
        minIndex = 1;
        maxValue = first;
        maxIndex = 0;
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>([
                [minIndex, "highlight"],
                [maxIndex, "highlight"],
            ]),
        ),
        edges: [],
        description: `Seeded from the first pair: minimum ${minValue}, maximum ${maxValue}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(),
    };
    step += 1;

    // Process the rest two at a time.
    let i = 2;
    while (i + 1 < arr.length) {
        const a = arr[i] as number;
        const b = arr[i + 1] as number;

        // One comparison orders the pair.
        comparisons += 1;
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [i + 1, "comparing"],
                ]),
            ),
            edges: [],
            description: `Comparing the pair (${a}, ${b}) once to order it.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta(),
        };
        step += 1;

        const smallerIndex = a <= b ? i : i + 1;
        const largerIndex = a <= b ? i + 1 : i;
        const smaller = arr[smallerIndex] as number;
        const larger = arr[largerIndex] as number;

        // The smaller half of the pair competes with the running minimum.
        const previousMin = minValue;
        comparisons += 1;
        if (smaller < minValue) {
            minValue = smaller;
            minIndex = smallerIndex;
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [smallerIndex, "comparing"],
                    [minIndex, "highlight"],
                ]),
            ),
            edges: [],
            description:
                smaller < previousMin
                    ? `${smaller} beats the old minimum ${previousMin}.`
                    : `${smaller} does not beat the minimum ${minValue}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(),
        };
        step += 1;

        // The larger half competes with the running maximum.
        const previousMax = maxValue;
        comparisons += 1;
        if (larger > maxValue) {
            maxValue = larger;
            maxIndex = largerIndex;
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [largerIndex, "comparing"],
                    [maxIndex, "highlight"],
                ]),
            ),
            edges: [],
            description:
                larger > previousMax
                    ? `${larger} beats the old maximum ${previousMax}.`
                    : `${larger} does not beat the maximum ${maxValue}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(),
        };
        step += 1;

        i += 2;
    }

    // An odd length leaves one element without a partner.
    if (i < arr.length) {
        const value = arr[i] as number;
        const previousMin = minValue;
        const previousMax = maxValue;
        comparisons += 2;
        if (value < minValue) {
            minValue = value;
            minIndex = i;
        }
        if (value > maxValue) {
            maxValue = value;
            maxIndex = i;
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                arr,
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [minIndex, "highlight"],
                    [maxIndex, "highlight"],
                ]),
            ),
            edges: [],
            description: `Leftover ${value} compared with both ${previousMin} and ${previousMax}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(),
        };
        step += 1;
    }

    // Final frame: both extremes are settled.
    yield {
        stepNumber: step,
        entities: makeBars(
            arr,
            new Map<number, EntityState>([
                [minIndex, "sorted"],
                [maxIndex, "sorted"],
            ]),
        ),
        edges: [],
        description: `Minimum ${minValue} and maximum ${maxValue} found in ${comparisons} comparisons.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta(),
    };
}

/** The Simultaneous Minimum and Maximum module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Compare elements two at a time. Ordering a pair costs one comparison, and then the smaller element only needs to face the minimum while the larger only faces the maximum. That saves one comparison per pair versus checking both extremes for every element.",
        invariants: [
            "After each pair, minValue is the smallest value seen so far and maxValue is the largest.",
            "Every processed element has been compared against exactly one of the two running extremes, or both for a leftover.",
        ],
        correctness:
            "For a pair (a, b) with a ≤ b, any new minimum must be a or smaller, so comparing a with the running minimum suffices; symmetrically any new maximum must be b or larger. The leftover element is checked against both. Induction over the pairs shows the final values are the true extremes of the whole array.",
        complexityRationale:
            "Each pair costs three comparisons and the leftover costs two, so the total is at most 3⌊n/2⌋ + 2, which is optimal up to the constant for finding both extremes. Only a constant number of variables are kept, so space is O(1).",
        uses: [
            "One-pass statistics over a data stream",
            "Normalizing values when both bounds are needed together",
            "Teaching comparison-count lower bounds",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 9 (Problem 9-1)",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
        ],
        workedExample:
            "For [7, 2, 9, 4, 1, 8, 5], seed from (7, 2) so min = 2 and max = 7. Pair (9, 4): order once, then 4 does not beat 2 and 9 beats 7. Pair (1, 8): 1 becomes the minimum, 8 becomes the maximum. Leftover 5 beats neither. Result min = 1, max = 9 in 9 comparisons.",
    },
    id: "simultaneous-min-max",
    name: "Simultaneous Minimum and Maximum",
    category: "searching",
    complexity: { time: "O(n)", space: "O(1)" },
    // Odd length so the leftover branch is exercised on the default run.
    defaultInput: [7, 2, 9, 4, 1, 8, 5],
    visualType: "array",
    run,
    pseudocode: [
        "start: seed min and max from the first element or first pair",
        "for each remaining pair (a, b): compare a with b once",
        "compare the smaller of the pair against min; keep the smaller",
        "compare the larger of the pair against max; keep the larger",
        "if one element is left over, compare it against both min and max",
        "done: report min and max in at most 3⌊n/2⌋+2 comparisons",
    ],
};

export default module;
