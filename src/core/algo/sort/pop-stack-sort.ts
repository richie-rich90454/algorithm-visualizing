/**
 * pop-stack-sort.ts - Pop-Stack Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pop-stack is a stack whose pop operation removes the top element together
 * with every element below it that continues a descending run. Applying one
 * pop-stack pass to a sequence is exactly the same as reversing each maximal
 * non-increasing run. Repeating the pass eventually sorts the sequence; the
 * permutations that need only one pass are exactly the layered permutations.
 *
 * This is a combinatorial sorting operator rather than a comparison sort. Its
 * interest comes from the structure it creates - layered permutations - which
 * links it to pattern avoidance and to stack-sortable permutations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) per pass; at most n passes in the worst case -> O(n^2)
 *   Space: O(1) auxiliary (the reversals are in place)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The run being reversed is YELLOW (comparing).
 *   - Elements already placed by the reversal are PINK (highlight).
 *   - The final sorted array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on any sequence; duplicates are handled by treating equal
 *     neighbors as part of the same descending run.
 *   - One pass is deterministic; the number of passes is the interesting cost.
 *   - A permutation is sortable in one pass exactly when it avoids 231 and 312.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The values to draw, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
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

function isSorted(values: number[]): boolean {
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i] as number) < (values[i - 1] as number)) return false;
    }
    return true;
}

/**
 * The Pop-Stack Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [4, 1, 5, 2, 6, 3, 7, 0];

    let step = 0;
    let passes = 0;
    let reversals = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial sequence - a pop-stack pass reverses every descending run.",
        codeLineNumber: 0,
        layout: "array",
        meta: { passes, reversals },
    };
    step += 1;

    const maxPasses = arr.length * arr.length + 5;

    while (passes < maxPasses && !isSorted(arr)) {
        passes += 1;
        yield {
            stepNumber: step,
            entities: makeBars(arr),
            edges: [],
            description: `Pass ${passes}: scanning for maximal non-increasing runs.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { passes, reversals },
        };
        step += 1;

        let i = 0;
        while (i < arr.length) {
            let j = i;
            while (j + 1 < arr.length && (arr[j] as number) >= (arr[j + 1] as number)) j += 1;

            if (j > i) {
                let left = i;
                let right = j;
                while (left < right) {
                    const tmp = arr[left] as number;
                    arr[left] = arr[right] as number;
                    arr[right] = tmp;
                    left += 1;
                    right -= 1;
                }
                reversals += 1;

                const states = new Map<number, EntityState>();
                for (let k = i; k <= j; k += 1)
                    states.set(k, k === i || k === j ? "comparing" : "highlight");
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, states),
                    edges: [],
                    description: `Reversed the descending run [${i}..${j}].`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { passes, reversals },
                };
                step += 1;
            }

            i = j + 1;
        }

        if (isSorted(arr)) {
            const sortedStates = new Map<number, EntityState>(
                arr.map((_, index) => [index, "sorted"]),
            );
            yield {
                stepNumber: step,
                entities: makeBars(arr, sortedStates),
                edges: [],
                description: `Pass ${passes} produced a nondecreasing sequence - stop.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { passes, reversals },
            };
            step += 1;
        } else {
            yield {
                stepNumber: step,
                entities: makeBars(arr),
                edges: [],
                description: `Pass ${passes} left a descent - run another pass.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { passes, reversals },
            };
            step += 1;
        }
    }

    const doneStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, doneStates),
        edges: [],
        description: `Sorted after ${passes} pass(es) and ${reversals} reversal(s).`,
        codeLineNumber: 5,
        layout: "array",
        meta: { passes, reversals },
    };
}

/** The Pop-Stack Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "pop-stack-sort",
    name: "Pop-Stack Sort",
    category: "sorting",
    complexity: { time: "O(n^2) worst", space: "O(1)" },
    defaultInput: [4, 1, 5, 2, 6, 3, 7, 0],
    visualType: "array",
    run,
    pseudocode: [
        "start: A <- input, pass <- 1",
        "scan A left to right for maximal non-increasing runs",
        "reverse each run in place (one pop-stack operation)",
        "if A is nondecreasing: stop",
        "otherwise pass <- pass + 1 and repeat",
        "done: A is sorted",
    ],
    education: {
        intuition:
            "A pop-stack pops a whole descending run at once. Reversing every maximal non-increasing run is the same operator, and repeating it gradually turns the sequence into ordered layers.",
        invariants: [
            "After one pass, every maximal run is nondecreasing and run boundaries are ascents.",
            "Each pass preserves the multiset of values.",
        ],
        correctness:
            "Each pass reverses every maximal non-increasing run, so a run boundary is always an ascent afterwards. The multiset of values never changes, and the loop stops as soon as no descent remains. For a permutation the one-pass sortable cases are exactly the layered permutations (those avoiding 231 and 312); further passes reduce the remaining descents until the identity is reached.",
        complexityRationale:
            "A pass scans and reverses each element at most once, so it is O(n). The number of passes is bounded by the length of the permutation, giving O(n^2) worst-case time with O(1) auxiliary space.",
        uses: [
            "Studying layered permutations and pattern avoidance",
            "A concrete example of a stack with a bulk pop operation",
            "Teaching why a sorting operator can be non-idempotent",
        ],
        references: [
            "Avis and Newborn, On pop-stacks in series, Utilitas Mathematica, 1981",
            "Claesson, Enumerating permutations sortable by k passes through a pop-stack, 2017",
        ],
        workedExample:
            "Start [3, 1, 4, 2]. Runs are [3,1] and [4,2]; reversing gives [1,3,2,4]. Runs are [1], [3,2], [4]; reversing gives [1,2,3,4].",
    },
};

export default module;
