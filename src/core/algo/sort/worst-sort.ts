/**
 * worst-sort.ts - Worst Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Worst sort is quicksort with a vendetta. Instead of a good pivot it evaluates
 * every candidate and picks the one that maximizes (left size)² + (right size)²,
 * which always favors the most unbalanced split. The result is the quicksort
 * worst case on every input, by construction. It still sorts correctly; it just
 * refuses every opportunity to be fast.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) work (O(n^2) data comparisons plus pivot scouting)
 *   Space: O(n) recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate pivot is YELLOW (comparing).
 *   - The current worst pivot is PURPLE (pivot).
 *   - The partitioned pivot is PURPLE (pivot); sorted ranges turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correct but deliberately degenerate.
 *   - Deterministic: ties go to the first candidate.
 *   - A vivid demonstration of why pivot choice matters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface WorstInput {
    values?: number[];
}

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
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

/**
 * The Worst Sort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: WorstInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as WorstInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [6, 2, 5, 1, 4, 3];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let partitions = 0;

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
        meta: { comparisons, partitions },
    });

    const swap = (i: number, j: number): void => {
        const a = arr[i] as number;
        const b = arr[j] as number;
        arr[i] = b;
        arr[j] = a;
    };

    function* worst(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (lo >= hi) {
            const states = new Map<number, EntityState>();
            if (lo === hi) {
                states.set(lo, "sorted");
            }
            yield frame(states, `Range [${lo}..${hi}] has at most one element.`, 0);
            return;
        }

        yield frame(new Map(), `Choosing a pivot for A[${lo}..${hi}].`, 1);

        let best = lo;
        let bestCost = -1;

        yield frame(new Map(), `Evaluate every candidate pivot in A[${lo}..${hi}].`, 2);

        for (let p = lo; p <= hi; p += 1) {
            const candidate = arr[p] as number;
            let placed = 0;
            for (let i = lo; i <= hi; i += 1) {
                if (i !== p && (arr[i] as number) <= candidate) {
                    placed += 1;
                }
            }
            const split = lo + placed;
            const cost = (split - lo) ** 2 + (hi - split) ** 2;
            yield frame(
                new Map<number, EntityState>([[p, "comparing"]]),
                `Candidate ${p}: simulated split ${split}, left ${split - lo}, right ${hi - split}, cost ${cost}.`,
                3,
            );
            if (cost > bestCost) {
                bestCost = cost;
                best = p;
                yield frame(
                    new Map<number, EntityState>([[best, "pivot"]]),
                    `New worst pivot: ${best} with cost ${bestCost}.`,
                    4,
                );
            }
        }

        const pivotValue = arr[best] as number;
        swap(best, hi);
        let store = lo;
        for (let i = lo; i < hi; i += 1) {
            comparisons += 1;
            if ((arr[i] as number) <= pivotValue) {
                swap(i, store);
                store += 1;
            }
        }
        swap(store, hi);
        const split = store;
        partitions += 1;

        yield frame(
            new Map<number, EntityState>([[split, "pivot"]]),
            `Partitioned around ${pivotValue}: the pivot landed at index ${split}.`,
            5,
        );

        yield frame(new Map(), `Recursing on [${lo}..${split - 1}] and [${split + 1}..${hi}].`, 6);
        yield* worst(lo, split - 1);
        yield* worst(split + 1, hi);
    }

    yield* worst(0, n - 1);

    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
        `Done: ${comparisons} comparison(s) across ${partitions} partition(s) - the worst case, achieved on purpose.`,
        7,
    );
}

/** The Worst Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Quicksort is fast when the pivot splits the range evenly. Worst sort does the opposite: it tries every candidate pivot, scores each by how lopsided the split would be, and picks the most lopsided one. It sorts correctly but always takes the quadratic path.",
        invariants: [
            "The chosen pivot maximizes the simulated split cost (left size)² + (right size)² over the range.",
            "Every element left of the pivot is at most the pivot; every element right of it is at least the pivot.",
            "Each recursive call works on a strictly smaller range.",
        ],
        correctness:
            "The partition places the pivot in its final position and puts smaller-or-equal values to its left and larger-or-equal values to its right. Recursing on both sides therefore sorts every element, and the recursion terminates because each side is strictly shorter than the range. Correctness does not depend on the pivot being good, only on the partition being valid.",
        complexityRationale:
            "For each candidate pivot the module simulates the partition in O(n) to learn the real split, so one level costs O(n²). Maximizing (left)² + (right)² always favors a split with one empty side, so each partition removes exactly one element and the depth is n. The recurrence T(n) = T(n-1) + O(n²) solves to O(n³) total work, of which O(n²) are data comparisons. The recursion stack uses O(n) space.",
        uses: [
            "Teaching why pivot selection determines quicksort's performance",
            "A deterministic adversarial input generator for quicksort tests",
            "Contrasting average-case and worst-case analysis"
        ],
        references: [
            "Hoare, C. A. R., Quicksort, The Computer Journal, 1962",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
            "Sedgewick and Wayne, Algorithms, Section 2.3",
        ],
        workedExample:
            "For [6, 2, 5, 1, 4, 3] the candidate 6 would split after all five others, cost 0² + 5² = 25, and no candidate beats it. The pivot 6 is the maximum, so the partition leaves five elements on its left and the next call repeats the trick on the five-element range.",
    },
    id: "worst-sort",
    name: "Worst Sort",
    category: "sorting",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: [6, 2, 5, 1, 4, 3],
    visualType: "array",
    run,
    pseudocode: [
        "worstSort(lo, hi): if lo ≥ hi, the range is already sorted",
        "choose ← lo; bestCost ← -1",
        "for each candidate pivot p from lo to hi:",
        "cost ← (split - lo)² + (hi - split)²   // simulate the split for p",
        "if cost > bestCost: bestCost ← cost; choose ← p",
        "partition A[lo..hi] around A[choose]; let split be the pivot's final index",
        "worstSort(lo, split - 1); worstSort(split + 1, hi)",
        "done: report comparisons and the sorted array",
    ],
};

export default module;
