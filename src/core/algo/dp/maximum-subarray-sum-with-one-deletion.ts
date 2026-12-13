/**
 * maximum-subarray-sum-with-one-deletion.ts - Maximum Subarray Sum with One Deletion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the largest sum of a non-empty contiguous subarray after deleting at
 * most one element from it. Two running states are enough:
 *
 *   deleted <- max(deleted + x, keep)   (drop x, or keep an earlier drop)
 *   keep    <- max(keep + x, x)         (plain Kadane, no drop yet)
 *   best    <- max(best, keep, deleted)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each array element is a bar.
 *   - The element being folded in is YELLOW (comparing).
 *   - The final frame is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - keep is ordinary Kadane on the prefix seen so far.
 *   - deleted always represents a non-empty subarray with exactly one
 *     removed element, or a very small sentinel before one exists.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NEG = -1_000_000_000;

function makeBars(nums: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return nums.map((value, index) => ({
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
    const task = (input as { nums?: number[] } | null) ?? {};
    const nums = task.nums ?? [1, -2, 0, 3];
    const n = nums.length;
    let step = 0;
    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeBars([0]),
            edges: [],
            description: "Empty input - nothing to compute.",
            codeLineNumber: 0,
            layout: "array",
            meta: { answer: 0 },
        };
        return;
    }
    let keep = NEG;
    let deleted = NEG;
    let best = NEG;
    yield {
        stepNumber: step,
        entities: makeBars(nums),
        edges: [],
        description: "Start with keep, deleted, and best all at negative infinity.",
        codeLineNumber: 0,
        layout: "array",
        meta: { keep, deleted, best },
    };
    step += 1;
    for (let i = 0; i < n; i += 1) {
        const x = nums[i] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(nums, new Map([[i, "active"]])),
            edges: [],
            description: `Fold in x = ${x} at index ${i}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { i, x, keep, deleted, best },
        };
        step += 1;
        deleted = Math.max(deleted + x, keep);
        yield {
            stepNumber: step,
            entities: makeBars(nums, new Map([[i, "comparing"]])),
            edges: [],
            description: `deleted = max(deleted + ${x}, keep) = ${deleted}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { i, x, keep, deleted, best },
        };
        step += 1;
        keep = Math.max(keep + x, x);
        yield {
            stepNumber: step,
            entities: makeBars(nums, new Map([[i, "comparing"]])),
            edges: [],
            description: `keep = max(keep + ${x}, ${x}) = ${keep}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { i, x, keep, deleted, best },
        };
        step += 1;
        best = Math.max(best, keep, deleted);
        yield {
            stepNumber: step,
            entities: makeBars(nums, new Map([[i, "highlight"]])),
            edges: [],
            description: `best = max(best, keep, deleted) = ${best}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { i, x, keep, deleted, best },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            nums,
            new Map(nums.map((_, index) => [index, "sorted"] as [number, EntityState])),
        ),
        edges: [],
        description: `Best subarray sum with at most one deletion: ${best}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { answer: best },
    };
}

const module: AlgorithmModule = {
    id: "maximum-subarray-sum-with-one-deletion",
    name: "Maximum Subarray Sum with One Deletion",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { nums: [1, -2, 0, 3] },
    visualType: "array",
    run,
    pseudocode: [
        "set up keep <- -infinity, deleted <- -infinity, best <- -infinity",
        "for each value x in the array",
        "deleted <- max(deleted + x, keep)",
        "keep <- max(keep + x, x)",
        "best <- max(best, keep, deleted)",
        "answer <- best",
    ],
    education: {
        intuition:
            "Track two best endings at once: the best subarray ending here with no deletion yet (keep), and the best ending here with exactly one deletion used (deleted). Adding x to a deleted run keeps the deletion; switching from keep to deleted drops x itself. The overall best is the maximum of both states at every step.",
        invariants: [
            "keep is the best non-empty subarray sum ending at the current index with no element removed.",
            "deleted is the best non-empty subarray sum ending at the current index with exactly one element removed, or a sentinel if impossible.",
            "best is the maximum of both states over all prefixes processed so far.",
        ],
        correctness:
            "Any optimal subarray with at most one deletion either uses no deletion, which is captured by Kadane's keep recurrence, or deletes one element, after which the remaining parts are two ordinary subarrays joined around the gap. The deleted recurrence either extends an existing one-deletion run or starts one by dropping the current element from a no-deletion run. By induction both states are optimal at each index, and taking their maximum yields the global optimum.",
        complexityRationale:
            "The array is scanned once and each element does constant work, so time is O(n). Only three scalars are stored, so space is O(1).",
        uses: [
            "Robust maximum-segment selection when one outlier may be discarded",
            "Signal smoothing where a single bad sample should be ignored",
            "A template for multi-state linear scans",
        ],
        references: [
            "Bentley, Programming Pearls (Kadane's algorithm)",
            "LeetCode 1186, Maximum Subarray Sum with One Deletion",
        ],
        workedExample:
            "For [1, -2, 0, 3], deleting -2 from the whole array gives 1 + 0 + 3 = 4, which beats every intact subarray, so the answer is 4.",
    },
};

export default module;
