/**
 * linear-search.ts – Linear Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Linear search scans the array from left to right, comparing each element to
 * the target until either a match is found or the end of the array is
 * reached. It is the simplest search algorithm and the only one that works on
 * unsorted data. The visualization walks a highlight across the array, so the
 * worst-case cost is plainly visible: every element gets examined when the
 * target is absent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) worst/average – every element may need checking
 *          O(1) best – target is the first element
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element currently being checked is YELLOW (comparing).
 *   - A match flashes GREEN (sorted) and the search stops.
 *   - If the search fails, the final frame is all IDLE with an error message.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on any array, sorted or not.
 *   - Also great for tiny arrays where the constant factors of binary search
 *     outweigh the asymptotics.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The array values, in display order.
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
 * The Linear Search generator.
 *
 * The input is an object `{ array: number[], target: number }` so the search
 * target travels with the data.
 *
 * @param input The search task: an array plus the value to find.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Normalize the input; fall back to a fixed example when malformed.
    const task = (input as { array?: number[]; target?: number } | null) ?? {};
    const arr = Array.isArray(task.array)
        ? [...(task.array as number[])]
        : [5, 3, 8, 1, 9, 2, 7, 4];
    const target = typeof task.target === "number" ? task.target : 7;

    let step = 0;
    let comparisons = 0;

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: `Searching for ${target} in the array.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, target },
    };
    step += 1;

    // Scan every position in order.
    let found = -1;
    for (let i = 0; i < arr.length; i += 1) {
        const value = arr[i];
        if (value === undefined) {
            continue;
        }
        comparisons += 1;

        // Mark the current element as being examined.
        const cmpStates = new Map<number, EntityState>([[i, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, cmpStates),
            edges: [],
            description: `Checking index ${i}: is ${value} the target ${target}?`,
            codeLineNumber: 1,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;

        // Found it – celebrate and stop early.
        if (value === target) {
            found = i;
            const foundStates = new Map<number, EntityState>([[i, "sorted"]]);
            yield {
                stepNumber: step,
                entities: makeBars(arr, foundStates),
                edges: [],
                description: `Found ${target} at index ${i} after ${comparisons} comparisons.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { comparisons, target, foundIndex: i },
            };
            step += 1;
            break;
        }

        // Not a match – advance to the next element.
        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[i, "visited"]])),
            edges: [],
            description: `${value} is not ${target} – advancing to index ${i + 1}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { comparisons, target },
        };
        step += 1;
    }

    // Report the final result, whether the target was found or absent.
    const finalStates = new Map<number, EntityState>();
    if (found >= 0) finalStates.set(found, "sorted");
    yield {
        stepNumber: step,
        entities: makeBars(arr, finalStates),
        edges: [],
        description:
            found >= 0
                ? `Done: ${target} is at index ${found} after ${comparisons} comparisons.`
                : `Done: ${target} is not in the array – checked all ${comparisons} elements.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, target, foundIndex: found },
    };
}

/** The Linear Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Check each element in order until the target is found or the array ends. It needs no ordering and works on any collection.",
        invariants: ["All positions before the current index have been checked and do not match."],
        correctness:
            "By induction the scan never skips an unchecked element; if a match exists it is eventually examined, and if the loop ends no match exists.",
        complexityRationale:
            "At most n comparisons, O(n) worst and average time; O(1) best case when the first element matches. Space is O(1).",
        uses: [
            "Small or unsorted collections",
            "Searching linked lists where random access is unavailable",
            "A baseline for measuring faster search structures",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 2",
            "Sedgewick and Wayne, Algorithms, Section 1.1",
        ],
        workedExample:
            "Search for 7 in [4, 9, 7, 2]. Compare 4, then 9, then 7; return index 2. Searching for 5 exhausts all four elements and returns not found.",
    },
    id: "linear-search",
    name: "Linear Search",
    category: "searching",
    complexity: { time: "O(n)", space: "O(1)" },
    // Target 7 sits near the right so several elements get checked first.
    defaultInput: { array: [5, 3, 8, 1, 9, 2, 7, 4], target: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "start with i ← 0 at the left edge of the array",
        "compare A[i] with target",
        "if A[i] = target: stop with the match index",
        "otherwise advance i and continue while i < n",
        "done: return the found index or report the target absent",
    ],
};

export default module;
