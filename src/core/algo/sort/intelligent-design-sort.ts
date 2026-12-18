/**
 * intelligent-design-sort.ts - Intelligent Design Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Intelligent design sort assumes the array was placed in its present order by
 * an intelligent designer, so that order must already be optimal. It performs
 * no comparisons, moves nothing, and returns the input unchanged in O(1). The
 * joke is that it is not a sort at all: it is a no-op with a philosophical
 * alibi. It never claims the values are nondecreasing unless they happen to be.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) - it does no work
 *   Space: O(1) - it allocates nothing beyond the returned copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every bar stays IDLE: nothing is inspected or moved.
 *   - The final frame marks bars GREEN (sorted) only if the values are already
 *     in nondecreasing order; otherwise they stay IDLE and the caption says so.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic and total: it returns for every input.
 *   - Not a sorting algorithm; it is a parody of assuming the answer.
 *   - Honest: the metadata records whether the output is sorted by value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DesignInput {
    values?: number[];
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** True when the array is nondecreasing. */
function isSorted(arr: number[]): boolean {
    return arr.every((value, index) => index === 0 || (arr[index - 1] as number) <= value);
}

/**
 * The Intelligent Design Sort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: DesignInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as DesignInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [5, 1, 4, 2, 3];

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons: 0, moves: 0, sortedByValue: isSorted(arr) },
    });

    yield frame(new Map(), `Observe A in its present order: [${arr.join(", ")}].`, 0);
    yield frame(new Map(), "Trust that this order is optimal by design.", 1);
    yield frame(new Map(), "Perform no comparisons and move no elements.", 2);

    const sortedByValue = isSorted(arr);
    const designStates = new Map<number, EntityState>();
    if (sortedByValue) {
        arr.forEach((_, index) => designStates.set(index, "sorted"));
    }
    yield frame(
        designStates,
        sortedByValue
            ? "Declare A sorted: the design happens to agree with the values."
            : "Declare A sorted in the designer's order (the values disagree, but that is not our problem).",
        3,
    );

    yield frame(
        designStates,
        `Done in O(1): A is returned unchanged${sortedByValue ? " and is sorted by value" : " and is not sorted by value"}.`,
        4,
    );
}

/** The Intelligent Design Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If an intelligent designer built the array in this exact order, then questioning the order is arrogant. Just declare it sorted and go home. It is a parody of arguments that assume a conclusion instead of demonstrating it.",
        invariants: [
            "The output is exactly the input, element for element.",
            "No comparison is ever made between two elements.",
            "No element is ever moved.",
        ],
        correctness:
            "The algorithm is correct with respect to its own specification, which is to return the input unchanged: the identity function trivially satisfies it. It is not correct as a sorting algorithm on unsorted input, and the module never pretends otherwise - the final caption reports whether the values are actually nondecreasing. That gap is the joke.",
        complexityRationale:
            "There are no loops over the data and no auxiliary structures, so the running time and extra space are both constant, O(1). It is asymptotically unbeatable and completely useless for sorting.",
        uses: [
            "A parody of assuming the desired conclusion",
            "A reminder that 'no work' is only correct when the answer is already right",
            "A baseline that any real sort must beat on unsorted input",
        ],
        references: [
            "Dawkins, The Blind Watchmaker (critique of design arguments)",
            "Wikipedia, Bogosort (humorous sorting algorithms)",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3] the algorithm returns [5, 1, 4, 2, 3] and reports sortedByValue = false: the designer's order is preserved, but 5 still precedes 1. On [1, 2, 3] it returns the same array and reports sortedByValue = true.",
    },
    id: "intelligent-design-sort",
    name: "Intelligent Design Sort",
    category: "sorting",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { values: [5, 1, 4, 2, 3] },
    visualType: "array",
    run,
    pseudocode: [
        "observe A: it was created in this exact order",
        "trust that the order is optimal by design",
        "perform no comparisons and no moves",
        "declare A sorted (in the designer's order)",
        "done: return A unchanged in O(1)",
    ],
};

export default module;
