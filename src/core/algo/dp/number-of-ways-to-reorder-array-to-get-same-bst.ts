/**
 * number-of-ways-to-reorder-array-to-get-same-bst.ts - Reorder Array to Get the Same BST
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts how many permutations of an array of distinct values build exactly
 * the same binary search tree as the original order.
 *
 * Inserting into a BST always keeps the root first. The remaining values split
 * into the ones smaller than the root and the ones larger, and each group
 * keeps its own relative order. If the left group has size L and the right
 * group size R, their insertion orders can interleave in C(L+R, L) ways
 * without changing the tree. Hence
 *
 *   ways(segment) = C(L+R, L) * ways(left) * ways(right)
 *
 * which is a DP over the segments of the recursion.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per array element.
 *   - The current segment is BLUE (active).
 *   - The root of the segment is PURPLE (pivot).
 *   - Smaller values are YELLOW (comparing), larger values are HIGHLIGHT.
 *   - The final count is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every segment preserves the original relative order of its elements.
 *   - The product counts interleavings of independent subtrees, so the result
 *     is the exact number of valid permutations.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const MOD = 1_000_000_007;

interface Item {
    value: number;
    index: number;
}

type FrameFn = (
    line: number,
    states: Map<number, EntityState>,
    description: string,
    meta?: Record<string, MetaValue>,
) => VisualFrame;

/**
 * Build bars for the original array.
 *
 * @param arr Array values.
 * @param states Optional index -> state overrides.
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
 * Count the permutations of one segment that rebuild its BST.
 *
 * @param items Segment items in original order.
 * @param frame Frame emitter bound to the run state.
 * @returns The number of permutations modulo 1e9+7.
 */
function* solve(items: Item[], frame: FrameFn): Generator<VisualFrame, number, unknown> {
    if (items.length === 0) return 1;

    const segment = new Set(items.map((item) => item.index));
    const segmentStates = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of segment) states.set(index, "active");
        return states;
    };

    yield frame(
        1,
        segmentStates(),
        `solve(${items.map((item) => item.value).join(", ")}) has length ${items.length}; a segment of length at most 1 contributes 1.`,
        { length: items.length },
    );
    if (items.length <= 1) return 1;

    const root = items[0] as Item;
    const less = items.slice(1).filter((item) => item.value < root.value);
    const greater = items.slice(1).filter((item) => item.value >= root.value);
    const splitStates = segmentStates();
    splitStates.set(root.index, "pivot");
    for (const item of less) splitStates.set(item.index, "comparing");
    for (const item of greater) splitStates.set(item.index, "highlight");
    yield frame(
        2,
        splitStates,
        `Root ${root.value}: ${less.length} smaller value(s) and ${greater.length} larger value(s), each keeping its order.`,
        { root: root.value, left: less.length, right: greater.length },
    );

    const waysLeft = yield* solve(less, frame);
    const waysRight = yield* solve(greater, frame);
    yield frame(3, segmentStates(), `Subtrees solved: left = ${waysLeft}, right = ${waysRight}.`, {
        waysLeft,
        waysRight,
    });

    const choose = binomial(less.length + greater.length, less.length);
    const ways = (((choose * waysLeft) % MOD) * waysRight) % MOD;
    yield frame(
        4,
        segmentStates(),
        `ways = C(${less.length + greater.length}, ${less.length}) * ${waysLeft} * ${waysRight} = ${ways}.`,
        { choose, ways },
    );
    yield frame(
        5,
        segmentStates(),
        "The binomial interleaves the left and right insertion orders without changing the BST.",
        { choose },
    );
    return ways;
}

/** Pascal's triangle modulo 1e9+7, grown on demand. */
const CHOOSE: number[][] = [[1]];

/**
 * Look up a binomial coefficient.
 *
 * @param n Total size.
 * @param k Chosen size.
 * @returns C(n, k) modulo 1e9+7.
 */
function binomial(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    while (CHOOSE.length <= n) {
        const prev = CHOOSE[CHOOSE.length - 1] ?? [1];
        const row: number[] = new Array<number>(prev.length + 1).fill(1);
        for (let i = 1; i < prev.length; i += 1) {
            row[i] = ((prev[i - 1] ?? 0) + (prev[i] ?? 0)) % MOD;
        }
        CHOOSE.push(row);
    }
    return CHOOSE[n]?.[k] ?? 0;
}

/**
 * The same-BST permutation counter.
 *
 * @param input `{ nums }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nums?: number[] } | null) ?? {};
    const nums = (Array.isArray(task.nums) ? task.nums : [3, 4, 5, 1, 2])
        .slice(0, 60)
        .map((value) => Math.trunc(Number(value)) || 0);
    const items: Item[] = nums.map((value, index) => ({ value, index }));
    let step = 0;

    const frame: FrameFn = (line, states, description, meta = {}) => ({
        stepNumber: step++,
        entities: makeBars(nums, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map(), "Set up: solve the whole array and multiply the segment counts.", {
        n: nums.length,
    });
    const ways = yield* solve(items, frame);
    yield frame(
        6,
        new Map(nums.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done: ${ways} permutations rebuild the same BST.`,
        { ways },
    );
}

/** The same-BST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "number-of-ways-to-reorder-array-to-get-same-bst",
    name: "Reorder Array to Get the Same BST",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { nums: [3, 4, 5, 1, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "set up ways <- 1 and solve the whole array",
        "solve(segment): a segment of length at most 1 contributes 1",
        "root <- segment[0]; split the rest into less and greater, keeping order",
        "waysLeft <- solve(less) and waysRight <- solve(greater)",
        "ways <- ways * C(len(less) + len(greater), len(less)) * waysLeft * waysRight",
        "the binomial interleaves the two insertion orders without changing the BST",
        "done: ways is the number of permutations rebuilding the same BST",
    ],
    education: {
        intuition:
            "A BST is determined by its root and by the two subtrees, and the root must be inserted first. Everything smaller than the root can be shuffled only among itself, and likewise for everything larger, but the two groups may interleave freely. That is exactly a choice of positions for the smaller group, hence a binomial factor, times the independent counts for each side.",
        invariants: [
            "Each recursive segment keeps the original relative order of its values.",
            "The left and right groups of a segment are exactly the values below and above its root.",
            "The returned count is the number of permutations of the segment that rebuild its BST.",
        ],
        correctness:
            "Every valid permutation starts with the root, then interleaves a valid left permutation and a valid right permutation. There are C(L+R, L) interleavings and, by induction, ways(left) and ways(right) valid orders per side, giving the recurrence. The base case of a single element has exactly one permutation. Induction over segment size therefore proves the count exact.",
        complexityRationale:
            "The recursion partitions each segment once, so the total work is O(n^2) in the worst case for a skewed tree, and the binomial table costs O(n^2). The recursion stack is O(n), so space is O(n^2) including the table.",
        uses: [
            "Counting insertion orders that yield a given search tree",
            "Teaching tree DP with binomial interleaving",
            "Analyzing the shape distribution of random BSTs",
        ],
        references: [
            "LeetCode problem 1569, Number of Ways to Reorder Array to Get Same BST",
            "Knuth, The Art of Computer Programming, Volume 3, binary search trees",
        ],
        workedExample:
            "For [3,4,5,1,2] the root is 3, with less = [1,2] and greater = [4,5]. Each side has one valid order, and C(4,2) = 6 interleavings give 6 permutations, including [3,1,2,4,5] and [3,4,1,5,2].",
    },
};

export default module;
