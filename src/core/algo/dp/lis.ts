/**
 * lis.ts – Longest Increasing Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The longest increasing subsequence (LIS) of an array is the longest
 * subsequence whose elements are strictly increasing. The classic O(n²)
 * dynamic program computes `dp[i]` = length of the LIS ending at index i:
 *
 *   dp[i] = 1 + max(dp[j]) over all j < i with a[j] < a[i].
 *
 * The answer is the maximum dp value.
 *
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being processed is YELLOW (comparing).
 *   - The predecessors that can extend it are PINK (highlight).
 *   - The chosen LIS elements are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The "best chain ending here" formulation is a DP template.
 *   - An O(n log n) version exists using patience-sorting tails.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a set of bar entities for the array.
 *
 * @param arr The array values.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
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
 * The LIS generator.
 *
 * @param input `{ array }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[] } | null) ?? {};
    const arr = task.array ?? [3, 1, 4, 1, 5, 9, 2, 6];

    const n = arr.length;
    let step = 0;

    // Edge case: empty array.
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty array – LIS length is 0.",
            codeLineNumber: 0,
            layout: "array",
            meta: { lisLen: 0 },
        };
        return;
    }

    // Frame 0: the untouched array.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Longest increasing subsequence – DP over ending positions.",
        codeLineNumber: 0,
        layout: "array",
        meta: { step },
    };
    step += 1;

    // dp[i] = LIS length ending at i.
    const dp = new Array<number>(n).fill(1);

    for (let i = 0; i < n; i += 1) {
        // Look for the best predecessor.
        const states = new Map<number, EntityState>([[i, "comparing"]]);
        for (let j = 0; j < i; j += 1) {
            if ((arr[j] ?? 0) < (arr[i] ?? 0)) {
                states.set(j, "highlight");
            }
        }

        yield {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description: `Processing index ${i} (value ${arr[i]}).`,
            codeLineNumber: i === 0 ? 4 : i === 1 ? 5 : 1,
            layout: "array",
            meta: { dp: [...dp] },
        };
        step += 1;

        // dp[i] = 1 + max dp[j] over smaller predecessors.
        for (let j = 0; j < i; j += 1) {
            if ((arr[j] ?? 0) < (arr[i] ?? 0)) {
                dp[i] = Math.max(dp[i] ?? 0, (dp[j] ?? 0) + 1);
            }
        }

        const doneStates = new Map<number, EntityState>([[i, "sorted"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, doneStates),
            edges: [],
            description: `dp[${i}] = 1 + best predecessor = ${dp[i]}.`,
            codeLineNumber: i === 0 ? 2 : 3,
            layout: "array",
            meta: { dp: [...dp] },
        };
        step += 1;
    }

    // The LIS length is the max dp value.
    const lisLen = Math.max(...dp);

    // Reconstruct one actual LIS by walking backwards: take the rightmost
    // index with each needed dp value whose value still extends the chain.
    const finalStates = new Map<number, EntityState>();
    let need = lisLen;
    let prevVal = Infinity;
    for (let i = n - 1; i >= 0 && need > 0; i -= 1) {
        if ((dp[i] ?? 0) === need && (arr[i] ?? 0) < prevVal) {
            finalStates.set(i, "sorted");
            prevVal = arr[i] ?? 0;
            need -= 1;
        }
    }

    const lisVals: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (finalStates.has(i)) {
            lisVals.push(arr[i] ?? 0);
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(arr, finalStates),
        edges: [],
        description: `LIS length = ${lisLen} (${lisVals.join(", ")}).`,
        codeLineNumber: 6,
        layout: "array",
        meta: { lisLen, dp: [...dp] },
    };
}

/** The LIS module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The longest increasing subsequence finds the longest chain of elements in order whose values strictly increase. The O(n^2) DP defines dp[i] as the length of the best increasing subsequence ending at index i. It scans all earlier positions j whose value is smaller and extends the best of them.",
        invariants: [
            "dp[i] is the length of the LIS ending exactly at i.",
            "Only predecessors j < i with array[j] < array[i] are valid extensions.",
            "Parent pointers record a predecessor achieving dp[i].",
        ],
        correctness:
            "Any increasing subsequence ending at i has a penultimate element j with smaller value and earlier index, so its length is dp[j] plus one. Taking the maximum over all such j gives dp[i] by optimal substructure. The overall answer is the maximum dp value, and following parents reconstructs the chain.",
        complexityRationale:
            "Each of n indices scans all earlier indices, costing O(n^2) time. The dp array and parent array use O(n) space; a patience-sorting variant improves time to O(n log n).",
        uses: [
            "Analyzing ordering and trends in data series",
            "A subroutine in some edit-distance and scheduling algorithms",
            "Competitive programming pattern for chain DP",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Section 15.4",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1.4",
        ],
        workedExample:
            "For [3,1,4,1,5,9,2,6] the DP values end with a maximum of 4, reconstructed as 1, 4, 5, 9. Each element is larger than the previous and appears later in the array.",
    },
    id: "lis",
    name: "Longest Increasing Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    // The LIS of this array is 1, 4, 5, 9 (length 4).
    defaultInput: { array: [3, 1, 4, 1, 5, 9, 2, 6] },
    visualType: "array",
    run,
    pseudocode: [
        "set up dp[i] <- 1 for subsequences of length one",
        "dp[i] holds LIS length ending exactly at index i",
        "dp[i] <- 1 + max over j < i with arr[j] < arr[i] of dp[j]",
        "scan i left to right checking all prior positions j",
        "extend only strictly increasing predecessor values",
        "track global best length and its ending index",
        "answer <- max(dp) with subsequence reconstructed via parents",
    ],
};

export default module;
