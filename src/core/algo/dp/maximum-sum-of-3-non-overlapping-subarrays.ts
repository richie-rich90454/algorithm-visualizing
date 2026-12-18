/**
 * maximum-sum-of-3-non-overlapping-subarrays.ts - Maximum Sum of 3 Non-Overlapping Subarrays
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an array and a window length k, chooses three disjoint windows of
 * length k whose total sum is as large as possible.
 *
 * Prefix sums give every window sum in O(1). Then two auxiliary arrays do the
 * heavy lifting:
 *
 *   left[i]  = best window sum inside A[0..i]
 *   right[i] = best window sum inside A[i..n-1]
 *
 * Trying every possible start s of the middle window, the best total is
 *
 *   left[s-1] + windowSum[s] + right[s+k]
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the array values.
 *   - Row 1 marks each window sum at its start index.
 *   - Row 2 holds the left best sums, row 3 the right best sums.
 *   - The window being processed is YELLOW (comparing).
 *   - The three chosen windows are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - left is nondecreasing and right is nonincreasing as indices grow.
 *   - The three windows are disjoint by construction: the middle starts at s,
 *     the left window ends at most at s-1, the right starts at least at s+k.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type CellValue = number | string;

/**
 * Build cells for a matrix of numbers or sentinel strings.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" -> state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: CellValue[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The three-window optimizer.
 *
 * @param input `{ nums, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nums?: number[]; k?: number } | null) ?? {};
    const nums = (task.nums ?? [1, 2, 1, 2, 6, 7, 5, 1]).map((v) => Math.trunc(v));
    const n = nums.length;
    const k = Math.max(1, Math.min(Math.trunc(task.k ?? 2), Math.max(1, Math.floor(n / 3))));

    const prefix = [0];
    for (const value of nums) prefix.push((prefix[prefix.length - 1] ?? 0) + value);
    const windowSum: number[] = [];
    for (let s = 0; s + k <= n; s += 1) {
        windowSum.push((prefix[s + k] ?? 0) - (prefix[s] ?? 0));
    }
    const left: Array<number | undefined> = new Array<number | undefined>(n).fill(undefined);
    const right: Array<number | undefined> = new Array<number | undefined>(n).fill(undefined);
    const leftStart: number[] = new Array<number>(n).fill(0);
    const rightStart: number[] = new Array<number>(n).fill(0);
    let best = Number.NEGATIVE_INFINITY;
    let bestStarts: number[] = [];
    let step = 0;

    const display = (): CellValue[][] => {
        const row1: CellValue[] = new Array<CellValue>(n).fill("\u00b7");
        for (let s = 0; s < windowSum.length; s += 1) row1[s] = windowSum[s] ?? 0;
        const row2: CellValue[] = left.map((v) => (v === undefined ? "\u00b7" : v));
        const row3: CellValue[] = right.map((v) => (v === undefined ? "\u00b7" : v));
        return [[...nums], row1, row2, row3];
    };

    const markWindow = (states: Map<string, EntityState>, s: number, state: EntityState): void => {
        for (let c = s; c < s + k; c += 1) states.set(`0,${c}`, state);
    };

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map(),
        `Set up prefix sums and ${windowSum.length} window sums of length ${k}.`,
        {
            n,
            k,
        },
    );

    let running = Number.NEGATIVE_INFINITY;
    let runningStart = 0;
    for (let i = k - 1; i < n; i += 1) {
        const s = i - k + 1;
        if ((windowSum[s] ?? Number.NEGATIVE_INFINITY) > running) {
            running = windowSum[s] ?? Number.NEGATIVE_INFINITY;
            runningStart = s;
        }
        left[i] = running;
        leftStart[i] = runningStart;
        const states = new Map<string, EntityState>([[`2,${i}`, "comparing"]]);
        markWindow(states, s, "active");
        yield frame(1, states, `left[${i}] = best window ending at or before ${i} = ${running}.`, {
            i,
            best: running,
        });
    }

    running = Number.NEGATIVE_INFINITY;
    for (let i = n - k; i >= 0; i -= 1) {
        if ((windowSum[i] ?? Number.NEGATIVE_INFINITY) >= running) {
            running = windowSum[i] ?? Number.NEGATIVE_INFINITY;
            runningStart = i;
        }
        right[i] = running;
        rightStart[i] = runningStart;
        const states = new Map<string, EntityState>([[`3,${i}`, "comparing"]]);
        markWindow(states, i, "active");
        yield frame(
            2,
            states,
            `right[${i}] = best window starting at or after ${i} = ${running}.`,
            {
                i,
                best: running,
            },
        );
    }

    for (let s = k; s + 2 * k <= n; s += 1) {
        const states = new Map<string, EntityState>();
        markWindow(states, s, "comparing");
        yield frame(3, states, `Middle window starts at ${s}.`, { s });

        const total = (left[s - 1] ?? 0) + (windowSum[s] ?? 0) + (right[s + k] ?? 0);
        const all = new Map<string, EntityState>();
        markWindow(all, leftStart[s - 1] ?? s - k, "active");
        markWindow(all, s, "comparing");
        markWindow(all, rightStart[s + k] ?? s + k, "active");
        yield frame(4, all, `total = left[${s - 1}] + window[${s}] + right[${s + k}] = ${total}.`, {
            s,
            total,
        });

        if (total > best) {
            best = total;
            bestStarts = [leftStart[s - 1] ?? s - k, s, rightStart[s + k] ?? s + k];
            const better = new Map<string, EntityState>();
            markWindow(better, bestStarts[0] ?? s - k, "sorted");
            markWindow(better, s, "sorted");
            markWindow(better, bestStarts[2] ?? s + k, "sorted");
            yield frame(5, better, `New best total ${best} with starts ${bestStarts.join(", ")}.`, {
                best,
            });
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (const s of bestStarts) markWindow(finalStates, s, "sorted");
    yield frame(
        6,
        finalStates,
        Number.isFinite(best)
            ? `Done: maximum total ${best} from windows starting at ${bestStarts.join(", ")}.`
            : "Done: no three disjoint windows fit.",
        { best: Number.isFinite(best) ? best : 0, starts: bestStarts },
    );
}

/** The three-window module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-sum-of-3-non-overlapping-subarrays",
    name: "Maximum Sum of 3 Non-Overlapping Subarrays",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { nums: [1, 2, 1, 2, 6, 7, 5, 1], k: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up prefix sums and windowSum[s] <- sum of A[s..s+k-1]",
        "left[i] <- best window sum inside A[0..i]",
        "right[i] <- best window sum inside A[i..n-1]",
        "for each middle window start s <- k to n-2k",
        "total <- left[s-1] + windowSum[s] + right[s+k]",
        "if total > best: best <- total and record the three starts",
        "done: best is the maximum sum of three disjoint length-k windows",
    ],
    education: {
        intuition:
            "Once the middle window is fixed, the best left window cannot use anything to its right and the best right window cannot use anything to its left, so the two arrays left and right answer each side independently. Sweeping the middle start then evaluates every split in constant time.",
        invariants: [
            "left[i] is the maximum window sum with end index at most i.",
            "right[i] is the maximum window sum with start index at least i.",
            "The three windows chosen for a middle start s are pairwise disjoint.",
        ],
        correctness:
            "For any optimal triple let s be the start of its middle window. The left window lies in A[0..s-1] and the right window in A[s+k..n-1], so left[s-1] and right[s+k] are at least as good as the optimal ones, and the evaluated total is at least the optimum. Conversely every evaluated total comes from three real disjoint windows, so it cannot exceed the optimum. The sweep therefore returns exactly the optimum.",
        complexityRationale:
            "Prefix sums and the window sums take O(n), the left and right sweeps take O(n), and the middle sweep takes O(n), so the total is O(n). The arrays use O(n) space.",
        uses: [
            "Selecting several disjoint high-value segments",
            "Teaching prefix and suffix DP combination",
            "Resource allocation over a sequence with a fixed block size",
        ],
        references: [
            "LeetCode problem 689, Maximum Sum of 3 Non-Overlapping Subarrays",
            "Bentley, Programming Pearls, maximum subarray discussion",
        ],
        workedExample:
            "For [1,2,1,2,6,7,5,1] with k = 2 the window sums are 3, 3, 3, 8, 13, 12, 6. The best split takes 3 at start 0, 13 at start 4, and 6 at start 6 for a total of 22.",
    },
};

export default module;
