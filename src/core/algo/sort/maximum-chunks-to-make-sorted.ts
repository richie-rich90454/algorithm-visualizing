/**
 * maximum-chunks-to-make-sorted.ts - Maximum Chunks to Make Sorted
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an array, split it into as many contiguous chunks as possible so that
 * sorting each chunk on its own leaves the whole array sorted. A cut after
 * index i is safe exactly when every value on the left is at most every value
 * on the right, which is the same as prefixMax[i] <= suffixMin[i + 1]. Every
 * safe cut is independent, so taking all of them is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - two scans for the extrema plus one scan for the cuts
 *   Space: O(n) for the prefix maxima and suffix minima
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The index being scanned is YELLOW (comparing).
 *   - A closed chunk turns GREEN (sorted).
 *   - The cut position flashes RED (swapped).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[] = [2, 4, 1, 3, 5];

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
        ? (input as unknown[])
              .filter(
                  (value): value is number => typeof value === "number" && Number.isFinite(value),
              )
              .slice()
        : [...DEFAULT_INPUT];
    const n = values.length;

    let step = 0;
    let chunks = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { chunks, ...extra },
    });

    yield frame(new Map(), "Start with the array and no chunk closed yet.", 0);
    step += 1;

    if (n === 0) {
        yield frame(new Map(), "Done: an empty array has no chunks.", 6);
        return;
    }

    const prefixMax = new Array<number>(n).fill(0);
    let runningMax = -Infinity;
    for (let i = 0; i < n; i += 1) {
        runningMax = Math.max(runningMax, values[i] as number);
        prefixMax[i] = runningMax;
        yield frame(
            new Map<number, EntityState>([[i, "comparing"]]),
            `Prefix maximum through ${i} is ${runningMax}.`,
            1,
            { index: i, prefixMax: runningMax },
        );
        step += 1;
    }

    const suffixMin = new Array<number>(n + 1).fill(Infinity);
    for (let i = n - 1; i >= 0; i -= 1) {
        suffixMin[i] = Math.min(suffixMin[i + 1] as number, values[i] as number);
        yield frame(
            new Map<number, EntityState>([[i, "highlight"]]),
            `Suffix minimum from ${i} onward is ${suffixMin[i]}.`,
            2,
            { index: i, suffixMin: suffixMin[i] as number },
        );
        step += 1;
    }

    let chunkStart = 0;
    for (let i = 0; i < n; i += 1) {
        const settled = new Map<number, EntityState>();
        for (let k = chunkStart; k <= i; k += 1) settled.set(k, "highlight");
        settled.set(i, "comparing");
        yield frame(settled, `Examine the boundary after index ${i}.`, 3, { index: i });
        step += 1;

        const canCut = (prefixMax[i] as number) <= (suffixMin[i + 1] as number);
        yield frame(
            new Map<number, EntityState>([[i, "comparing"]]),
            `Prefix maximum ${prefixMax[i]} versus suffix minimum ${suffixMin[i + 1]}: ${canCut ? "a cut is safe" : "keep the chunk open"}.`,
            4,
            { index: i, prefixMax: prefixMax[i] as number, suffixMin: suffixMin[i + 1] as number },
        );
        step += 1;

        if (canCut) {
            chunks += 1;
            const closed = new Map<number, EntityState>();
            for (let k = 0; k <= i; k += 1) closed.set(k, "sorted");
            closed.set(i, "swapped");
            yield frame(
                closed,
                `Close chunk ${chunks} over indices ${chunkStart} through ${i}.`,
                5,
                { index: i },
            );
            step += 1;
            chunkStart = i + 1;
        }
    }

    yield frame(
        new Map<number, EntityState>(
            values.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: the array splits into ${chunks} independently sortable chunks.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "maximum-chunks-to-make-sorted",
    name: "Maximum Chunks to Make Sorted",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the array and a chunk count of zero",
        "scan left to right, recording the prefix maximum at every index",
        "scan right to left, recording the suffix minimum at every index",
        "for each index i from left to right",
        "if prefix maximum up to i is at most suffix minimum after i",
        "close a chunk here and count it",
        "done: report the number of chunks",
    ],
    education: {
        intuition:
            "A chunk boundary is safe when nothing on its left can belong on its right. Tracking the largest value seen so far on the left and the smallest value remaining on the right turns that condition into one comparison, so a single pass over the boundaries finds every place the array can be cut.",
        invariants: [
            "prefixMax[i] is the maximum of values[0..i].",
            "suffixMin[i] is the minimum of values[i..n-1], with suffixMin[n] equal to infinity.",
            "After closing a chunk, every value before the next chunk is at most every value after it.",
        ],
        correctness:
            "If prefixMax[i] <= suffixMin[i + 1], sorting the left part and the right part separately keeps the concatenation sorted, so the cut is safe. If prefixMax[i] > suffixMin[i + 1], some value on the left exceeds some value on the right, so no arrangement that never moves values across the boundary can be sorted, and the cut is impossible. Safe cuts are therefore exactly the feasible ones, and choosing all of them maximizes the chunk count.",
        complexityRationale:
            "The prefix scan, the suffix scan, and the boundary scan each visit n indices once, so the time is linear. Two arrays of length n plus one store the extrema, giving O(n) space.",
        uses: [
            "Deciding where independent subproblems can be sorted in parallel",
            "Streaming data where a segment can be finalized once its maximum is below the next minimum",
            "Teaching prefix and suffix invariants",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 2 (analyzing algorithms)",
            "Sedgewick and Wayne, Algorithms, Section 2.5 (applications of sorting)",
        ],
        workedExample:
            "For [2, 4, 1, 3, 5] the prefix maxima are 2, 4, 4, 4, 5 and the suffix minima after each index are 1, 1, 3, 5, infinity. The condition holds only after indices 3 and 4, so there are two chunks: [2, 4, 1, 3] and [5].",
    },
};

export default module;
